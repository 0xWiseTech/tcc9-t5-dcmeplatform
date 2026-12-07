import "dotenv/config";

import { prisma } from "../src/database/prisma.js";
import { provider } from "../src/blockchain/provider.js";
import {
  indexConfirmedBlocks,
  IndexerReorgError
} from "../src/blockchain/indexer.service.js";

import { projectPendingEvents } from "../src/blockchain/event-projector.js";

const pollInterval = Number(
  process.env.INDEXER_POLL_INTERVAL_MS ?? 15000
);

if (!Number.isSafeInteger(pollInterval) || pollInterval < 1000) {
  throw new Error("INDEXER_POLL_INTERVAL_MS must be at least 1000");
}

let stopping = false;

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

process.once("SIGINT", () => {
  stopping = true;
  console.log("\nShutdown requested...");
});

process.once("SIGTERM", () => {
  stopping = true;
  console.log("\nTermination requested...");
});

async function main() {
  console.log("Continuous blockchain indexer started.");
  console.log(`Polling interval: ${pollInterval}ms`);

  while (!stopping) {
    try {
      const indexing = await indexConfirmedBlocks();
      const projection = await projectPendingEvents();

      if (
        indexing.rangesProcessed > 0 ||
        projection.newlyProjected > 0 ||
        projection.newlyFailed > 0
      ) {
        console.log("\nSYNC CYCLE COMPLETED");
        console.log("Indexed ranges:", indexing.rangesProcessed);
        console.log("New events:", indexing.newEvents);
        console.log("New projections:", projection.newlyProjected);
        console.log("Projection failures this cycle:", projection.newlyFailed);
        console.log("Events with outstanding errors:", projection.failedEvents);
        console.log("Processed through:", indexing.lastProcessedBlock);
      }
    } catch (error) {
      if (error instanceof IndexerReorgError) {
        console.error("CRITICAL: Chain reorganization detected.");
        console.error(error.message);
        console.error("Worker stopped for manual reconciliation.");
        break;
      }

      console.error("Synchronization cycle failed:", error);
      console.error("The worker will retry on the next cycle.");
    }

    if (!stopping) {
      await sleep(pollInterval);
    }
  }
}

main()
  .catch((error: unknown) => {
    console.error("Indexer worker stopped:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await provider.destroy();
    console.log("Indexer worker shut down.");
  });
