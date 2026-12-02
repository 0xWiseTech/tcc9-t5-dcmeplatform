import "dotenv/config";

import { prisma } from "../src/database/prisma.js";
import { provider } from "../src/blockchain/provider.js";
import { indexConfirmedBlocks } from "../src/blockchain/indexer.service.js";

async function main() {
  console.log("Starting one-shot blockchain indexing...");

  const result = await indexConfirmedBlocks();

  console.log("\nINDEXING COMPLETE");
  console.log("Latest block:", result.latestBlock);
  console.log("Safe head:", result.safeHead);
  console.log("Ranges processed:", result.rangesProcessed);
  console.log("New events:", result.newEvents);
  console.log("Last processed block:", result.lastProcessedBlock);
}

main()
  .catch((error: unknown) => {
    console.error("Indexer failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await provider.destroy();
  });
