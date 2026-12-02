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

function getCampaignId(args: unknown): string | null {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return null;
  }

  const value = (args as Record<string, unknown>).campaignId;
  return typeof value === "string" ? value : null;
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
      where: { chainId, contractAddress: address },
      orderBy: { blockNumber: "desc" }
    })
  ]);

  if (!state?.lastProcessedHash) {
    throw new Error("No valid saved indexer checkpoint exists");
  }

  const candidates: CheckpointCandidate[] = [
    {
      blockNumber: state.lastProcessedBlock,
      blockHash: state.lastProcessedHash,
      source: "current indexer state"
    },
    ...history.map((item) => ({
      blockNumber: item.blockNumber,
      blockHash: item.blockHash,
      source: "checkpoint history"
    }))
  ];

  const unique = new Map<string, CheckpointCandidate>();

  for (const candidate of candidates) {
    const key =
      `${candidate.blockNumber}:${candidate.blockHash.toLowerCase()}`;

    if (!unique.has(key)) unique.set(key, candidate);
  }

  const matchingCheckpoint = await findLastCommonCheckpoint(
    [...unique.values()],
    async (blockNumber) => {
      const block = await provider.getBlock(blockNumber);
      return block?.hash ?? null;
    }
  );

  if (!matchingCheckpoint) {
    throw new Error(
      "No common checkpoint found. Manual investigation is required."
    );
  }

  const events = await prisma.chainEvent.findMany({
    where: {
      chainId,
      contractAddress: address,
      canonical: true,
      blockNumber: { gt: matchingCheckpoint.blockNumber }
    },
    orderBy: [
      { blockNumber: "asc" },
      { logIndex: "asc" }
    ],
    select: {
      id: true,
      eventName: true,
      transactionHash: true,
      logIndex: true,
      blockNumber: true,
      blockHash: true,
      args: true
    }
  });

  const blockHashes = new Map<bigint, string>();

  for (const event of events) {
    if (blockHashes.has(event.blockNumber)) continue;

    const blockNumber = Number(event.blockNumber);

    if (!Number.isSafeInteger(blockNumber)) {
      throw new Error("Unsafe event block number encountered");
    }

    const block = await provider.getBlock(blockNumber);

    if (!block?.hash) {
      throw new Error(
        `Unable to verify event block ${blockNumber}. Preview aborted.`
      );
    }

    blockHashes.set(
      event.blockNumber,
      block.hash.toLowerCase()
    );
  }

  const orphanEvents = events.filter((event) => {
    const currentHash = blockHashes.get(event.blockNumber);
    return currentHash !== event.blockHash.toLowerCase();
  });

  const orphanIds = orphanEvents.map((event) => event.id);

  const [
    contributions,
    votes,
    refunds,
    releases,
    evidence
  ] = await Promise.all([
    prisma.contribution.count({
      where: { chainEventId: { in: orphanIds } }
    }),
    prisma.vote.count({
      where: { chainEventId: { in: orphanIds } }
    }),
    prisma.refundClaim.count({
      where: { chainEventId: { in: orphanIds } }
    }),
    prisma.fundRelease.count({
      where: { chainEventId: { in: orphanIds } }
    }),
    prisma.evidenceRecord.count({
      where: { chainEventId: { in: orphanIds } }
    })
  ]);

  const campaignIds = [
    ...new Set(
      orphanEvents
        .map((event) => getCampaignId(event.args))
        .filter((id): id is string => id !== null)
    )
  ];

  const affectedCampaigns = campaignIds.length
    ? await prisma.campaign.findMany({
        where: {
          chainId,
          contractAddress: address,
          onChainCampaignId: { in: campaignIds }
        },
        select: { id: true }
      })
    : [];

  const contributorAggregates = affectedCampaigns.length
    ? await prisma.campaignContributor.count({
        where: {
          campaignId: {
            in: affectedCampaigns.map((campaign) => campaign.id)
          }
        }
      })
    : 0;

  const eventTypes: Record<string, number> = {};

  for (const event of orphanEvents) {
    eventTypes[event.eventName] =
      (eventTypes[event.eventName] ?? 0) + 1;
  }

  console.log("\nREORGANIZATION RECONCILIATION PREVIEW");
  console.log("Network:", network.chainId.toString());
  console.log("Saved checkpoint:", state.lastProcessedBlock.toString());
  console.log("Last common checkpoint:", matchingCheckpoint.blockNumber.toString());
  console.log("Events examined:", events.length);
  console.log("Potential orphaned events:", orphanEvents.length);
  console.log("Affected campaigns:", affectedCampaigns.length);

  console.log("\nEVENTS BY TYPE:");
  console.log(eventTypes);

  console.log("\nLINKED RECORDS THAT WOULD BE AFFECTED:");
  console.log("Contributions:", contributions);
  console.log("Votes:", votes);
  console.log("Refund claims:", refunds);
  console.log("Fund releases:", releases);
  console.log("Evidence records:", evidence);
  console.log(
    "Contributor aggregates in affected campaigns:",
    contributorAggregates
  );

  if (orphanEvents.length > 0) {
    console.log("\nPOTENTIAL ORPHANED EVENT DETAILS:");

    for (const event of orphanEvents.slice(0, 20)) {
      console.log({
        eventName: event.eventName,
        transactionHash: event.transactionHash,
        blockNumber: event.blockNumber.toString(),
        storedBlockHash: event.blockHash,
        currentBlockHash: blockHashes.get(event.blockNumber)
      });
    }

    if (orphanEvents.length > 20) {
      console.log("Additional events omitted:", orphanEvents.length - 20);
    }
  }

  console.log("\nPREVIEW ONLY.");
  console.log("No database records were modified.");
  console.log("No reconciliation was performed.");
}

main()
  .catch((error: unknown) => {
    console.error("Reconciliation preview failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await provider.destroy();
  });
