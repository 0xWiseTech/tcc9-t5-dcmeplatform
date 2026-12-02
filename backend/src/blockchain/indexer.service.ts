import "dotenv/config";

import { prisma } from "../database/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { provider } from "./provider.js";
import { escrowContract, contractAddress } from "./escrow.js";

const chainId = BigInt(process.env.CHAIN_ID ?? "11155111");
const address = contractAddress.toLowerCase();

const deploymentBlock = Number(process.env.DEPLOYMENT_BLOCK);
const confirmations = Number(
  process.env.INDEXER_CONFIRMATIONS ?? 12
);
const chunkSize = Number(
  process.env.INDEXER_CHUNK_SIZE ?? 10
);

export class IndexerReorgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IndexerReorgError";
  }
}

function validateConfiguration() {
  if (!Number.isSafeInteger(deploymentBlock) || deploymentBlock <= 0) {
    throw new Error("Invalid DEPLOYMENT_BLOCK");
  }

  if (!Number.isInteger(confirmations) || confirmations < 0) {
    throw new Error("Invalid INDEXER_CONFIRMATIONS");
  }

  if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > 10) {
    throw new Error("INDEXER_CHUNK_SIZE must be between 1 and 10");
  }
}

export async function indexConfirmedBlocks() {
  validateConfiguration();

  const network = await provider.getNetwork();

  if (network.chainId !== chainId) {
    throw new Error("Connected to an unexpected blockchain network");
  }

  const latestBlock = await provider.getBlockNumber();
  const safeHead = latestBlock - confirmations;

  const state = await prisma.indexerState.findUnique({
    where: {
      chainId_contractAddress: {
        chainId,
        contractAddress: address
      }
    }
  });

  let fromBlock = deploymentBlock;

  if (state) {
    const checkpointNumber = Number(state.lastProcessedBlock);

    if (!Number.isSafeInteger(checkpointNumber)) {
      throw new Error("Invalid saved indexer checkpoint");
    }

    const checkpoint = await provider.getBlock(checkpointNumber);

    if (!checkpoint?.hash || !state.lastProcessedHash) {
      throw new IndexerReorgError(
        "Saved checkpoint block or hash is unavailable. Manual reconciliation is required."
      );
    }

    if (
      checkpoint.hash.toLowerCase() !==
      state.lastProcessedHash.toLowerCase()
    ) {
      throw new IndexerReorgError(
        "Saved checkpoint hash changed. Manual reconciliation is required."
      );
    }

    // Preserve the verified checkpoint as a historical recovery point.
    await prisma.indexerCheckpoint.createMany({
      data: [{
        chainId,
        contractAddress: address,
        blockNumber: BigInt(checkpointNumber),
        blockHash: checkpoint.hash.toLowerCase()
      }],
      skipDuplicates: true
    });

    fromBlock = checkpointNumber + 1;
  }

  if (fromBlock > safeHead) {
    return {
      latestBlock,
      safeHead,
      rangesProcessed: 0,
      newEvents: 0,
      lastProcessedBlock: state?.lastProcessedBlock.toString() ?? null
    };
  }

  let rangesProcessed = 0;
  let newEvents = 0;
  let lastProcessedBlock = state?.lastProcessedBlock.toString() ?? null;

  for (
    let rangeStart = fromBlock;
    rangeStart <= safeHead;
    rangeStart += chunkSize
  ) {
    const rangeEnd = Math.min(
      rangeStart + chunkSize - 1,
      safeHead
    );

    const logs = await provider.getLogs({
      address: contractAddress,
      fromBlock: rangeStart,
      toBlock: rangeEnd
    });

    const blockCache = new Map<number, Awaited<ReturnType<typeof provider.getBlock>>>();

    const rows: Prisma.ChainEventCreateManyInput[] = [];

    for (const log of logs) {
      let block = blockCache.get(log.blockNumber);

      if (block === undefined) {
        block = await provider.getBlock(log.blockNumber);
        blockCache.set(log.blockNumber, block);
      }

      if (!block) {
        throw new Error(`Unable to retrieve block ${log.blockNumber}`);
      }

      if (
        !block.hash ||
        block.hash.toLowerCase() !== log.blockHash.toLowerCase()
      ) {
        throw new IndexerReorgError(
          `Event block hash changed at block ${log.blockNumber}`
        );
      }

      const parsed = escrowContract.interface.parseLog(log);

      if (!parsed) {
        continue;
      }

      const args: Record<string, string | boolean> = {};

      parsed.fragment.inputs.forEach((input, index) => {
        const value = parsed.args[index];
        const name = input.name || `arg${index}`;

        if (typeof value === "bigint") {
          args[name] = value.toString();
        } else if (
          typeof value === "string" ||
          typeof value === "boolean"
        ) {
          args[name] = value;
        } else {
          args[name] = String(value);
        }
      });

      rows.push({
        chainId,
        contractAddress: address,
        transactionHash: log.transactionHash,
        logIndex: log.index,
        blockNumber: BigInt(log.blockNumber),
        blockHash: log.blockHash.toLowerCase(),
        eventName: parsed.name,
        args,
        blockTimestamp: new Date(block.timestamp * 1000),
        canonical: true
      });
    }

    const checkpointBlock = await provider.getBlock(rangeEnd);

    if (!checkpointBlock?.hash) {
      throw new Error(`Unable to verify block ${rangeEnd}`);
    }

    const checkpointHash = checkpointBlock.hash.toLowerCase();

    const insertedCount = await prisma.$transaction(async (tx) => {
      let inserted = 0;

      if (rows.length > 0) {
        const result = await tx.chainEvent.createMany({
          data: rows,
          skipDuplicates: true
        });

        inserted = result.count;
      }

      await tx.indexerState.upsert({
        where: {
          chainId_contractAddress: {
            chainId,
            contractAddress: address
          }
        },

        create: {
          chainId,
          contractAddress: address,
          lastProcessedBlock: BigInt(rangeEnd),
          lastProcessedHash: checkpointHash
        },

        update: {
          lastProcessedBlock: BigInt(rangeEnd),
          lastProcessedHash: checkpointHash
        }
      });

      // Store the verified end-of-range block for future reconciliation.
      await tx.indexerCheckpoint.createMany({
        data: [{
          chainId,
          contractAddress: address,
          blockNumber: BigInt(rangeEnd),
          blockHash: checkpointHash
        }],
        skipDuplicates: true
      });

      return inserted;
    });

    newEvents += insertedCount;
    rangesProcessed++;
    lastProcessedBlock = String(rangeEnd);
  }

  return {
    latestBlock,
    safeHead,
    rangesProcessed,
    newEvents,
    lastProcessedBlock
  };
}
