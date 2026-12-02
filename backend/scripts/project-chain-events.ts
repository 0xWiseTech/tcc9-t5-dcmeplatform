import "dotenv/config";

import { prisma } from "../src/database/prisma.js";
import { provider } from "../src/blockchain/provider.js";
import { projectPendingEvents } from "../src/blockchain/event-projector.js";

async function main() {
  console.log("Starting event projection...");

  const result = await projectPendingEvents();

  console.log("\nPROJECTION COMPLETE");
  console.table(result);

  if (result.failedEvents > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error("Projection failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await provider.destroy();
  });
