import "dotenv/config";

import { prisma } from "../src/database/prisma.js";
import { provider } from "../src/blockchain/provider.js";
import {
  findLastCommonCheckpoint,
  type CheckpointCandidate
} from "../src/blockchain/checkpoint-recovery.js";

const chainId = BigInt(process.env.CHAIN_ID ?? "11155111");
const address = process.env.CONTRACT_ADDRESS?.toLowerCase();

if (!address) {
  throw new Error("CONTRACT_ADDRESS is not configured");
}

async function main() {
  const network = await provider.getNetwork();

  if (network.chainId !== chainId) {
    throw new Error("Connected to an unexpected blockchain network");
  }

  const [state, history] = await Promise.all([
    prisma.indexerState.findUnique({
      where: {
        chainId_contractAddress: {
          chainId,
          contractAddress: address
        }
      }
    }),
    prisma.indexerCheckpoint.findMany({
      where: {
        chainId,
        contractAddress: address
      },
      orderBy: { blockNumber: "desc" },
      take: 1000
    })
  ]);

  const candidates: CheckpointCandidate[] = [];

  if (state?.lastProcessedHash) {
    candidates.push({
      blockNumber: state.lastProcessedBlock,
      blockHash: state.lastProcessedHash,
      source: "current indexer state"
    });
  }

  for (const item of history) {
    candidates.push({
      blockNumber: item.blockNumber,
      blockHash: item.blockHash,
      source: "checkpoint history"
    });
  }

  const unique = new Map<string, CheckpointCandidate>();

  for (const candidate of candidates) {
    const key =
      `${candidate.blockNumber}:${candidate.blockHash.toLowerCase()}`;

    if (!unique.has(key)) {
      unique.set(key, candidate);
    }
  }

  const ordered = [...unique.values()];

  const match = await findLastCommonCheckpoint(
    ordered,
    async (blockNumber) => {
      const block = await provider.getBlock(blockNumber);
      return block?.hash ?? null;
    }
  );

  console.log("INDEXER REORGANIZATION CHECK");
  console.log("Network:", network.chainId.toString());
  console.log("Saved checkpoint:", state?.lastProcessedBlock.toString() ?? "none");
  console.log("Historical checkpoints:", history.length);
  console.log("Candidates to verify:", ordered.length);

  if (!match) {
    console.error("\nRESULT: No matching checkpoint was found.");
    console.error("Manual investigation and reconciliation are required.");
    console.error("No database records were modified.");
    process.exitCode = 2;
    return;
  }

  console.log("\nMATCHING CANONICAL CHECKPOINT FOUND");
  console.log("Block:", match.blockNumber.toString());
  console.log("Hash:", match.blockHash);
  console.log("Source:", match.source);

  const latestMatches =
    state !== null &&
    match.blockNumber === state.lastProcessedBlock &&
    match.blockHash.toLowerCase() ===
      state.lastProcessedHash?.toLowerCase();

  if (latestMatches) {
    console.log("\nRESULT: Latest saved checkpoint matches Sepolia.");
    console.log("No reorganization detected at the saved checkpoint.");
  } else {
    console.log("\nRESULT: A newer saved checkpoint does not match.");
    console.log("The matching block above is the latest common checkpoint found.");
    console.log("Manual reconciliation is required.");
  }

  console.log("\nNo database records were modified.");
}

main()
  .catch((error: unknown) => {
    console.error("Checkpoint verification failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await provider.destroy();
  });
