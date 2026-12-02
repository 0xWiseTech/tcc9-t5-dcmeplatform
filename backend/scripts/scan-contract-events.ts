import "dotenv/config";

import { provider } from "../src/blockchain/provider.js";
import {
  escrowContract,
  contractAddress
} from "../src/blockchain/escrow.js";

const deploymentBlock = Number(process.env.DEPLOYMENT_BLOCK);

if (
  !Number.isSafeInteger(deploymentBlock) ||
  deploymentBlock <= 0
) {
  throw new Error("Invalid DEPLOYMENT_BLOCK configuration");
}

const CHUNK_SIZE = 10;

async function scanContractEvents() {
  const latestBlock = await provider.getBlockNumber();

  if (deploymentBlock > latestBlock) {
    throw new Error("Deployment block is ahead of the current chain");
  }

  const eventCounts: Record<string, number> = {};
  const decodedEvents: Array<{
    blockNumber: number;
    transactionHash: string;
    eventName: string;
    args: Record<string, unknown>;
  }> = [];

  console.log(`Contract: ${contractAddress}`);
  console.log(`Starting block: ${deploymentBlock}`);
  console.log(`Latest block: ${latestBlock}`);

  for (
    let fromBlock = deploymentBlock;
    fromBlock <= latestBlock;
    fromBlock += CHUNK_SIZE
  ) {
    const toBlock = Math.min(
      fromBlock + CHUNK_SIZE - 1,
      latestBlock
    );

    const logs = await provider.getLogs({
      address: contractAddress,
      fromBlock,
      toBlock
    });

    console.log(
      `Scanned blocks ${fromBlock} - ${toBlock}: ${logs.length} logs`
    );

    for (const log of logs) {
      const parsed = escrowContract.interface.parseLog(log);

      if (!parsed) {
        continue;
      }

      const args: Record<string, unknown> = {};

      parsed.fragment.inputs.forEach((input, index) => {
        const value = parsed.args[index];

        args[input.name || `arg${index}`] =
          typeof value === "bigint"
            ? value.toString()
            : value;
      });

      decodedEvents.push({
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        eventName: parsed.name,
        args
      });

      eventCounts[parsed.name] =
        (eventCounts[parsed.name] ?? 0) + 1;
    }
  }

  console.log("\nEVENT SUMMARY");
  console.log(eventCounts);

  console.log("\nDECODED EVENTS");
  console.log(JSON.stringify(decodedEvents, null, 2));

  console.log(
    `\nTotal decoded events: ${decodedEvents.length}`
  );
}

scanContractEvents().catch((error: unknown) => {
  console.error("Event scanning failed:", error);
  process.exitCode = 1;
});
