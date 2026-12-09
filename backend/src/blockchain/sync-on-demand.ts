import {
  indexConfirmedBlocks,
  IndexerReorgError
} from "./indexer.service.js";

import { projectPendingEvents } from "./event-projector.js";

const SYNC_COOLDOWN_MS = 15_000;

let activeSync: Promise<void> | null = null;
let lastSyncStartedAt = 0;

export function requestBlockchainSync(): void {
  if (process.env.NODE_ENV === "test") return;
  if (activeSync) {
    return;
  }

  const now = Date.now();

  if (now - lastSyncStartedAt < SYNC_COOLDOWN_MS) {
    return;
  }

  lastSyncStartedAt = now;

  activeSync = (async () => {
    try {
      console.log("[campaign-sync] Starting on-demand synchronization...");

      const indexing = await indexConfirmedBlocks();

      const projection = await projectPendingEvents();

      console.log("[campaign-sync] Synchronization completed.", {
        latestBlock: indexing.latestBlock,
        safeHead: indexing.safeHead,
        rangesProcessed: indexing.rangesProcessed,
        newEvents: indexing.newEvents,
        lastProcessedBlock: indexing.lastProcessedBlock,
        newlyProjected: projection.newlyProjected,
        newlyFailed: projection.newlyFailed,
        failedEvents: projection.failedEvents
      });

    } catch (error) {
      if (error instanceof IndexerReorgError) {
        console.error(
          "[campaign-sync] CRITICAL: Blockchain reorganization detected.",
          error.message
        );
        return;
      }

      console.error(
        "[campaign-sync] Synchronization failed. It can retry on the next request.",
        error
      );
    }
  })().finally(() => {
    activeSync = null;
  });
}
