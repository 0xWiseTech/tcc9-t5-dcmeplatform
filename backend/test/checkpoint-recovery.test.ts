import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  findLastCommonCheckpoint,
  type CheckpointCandidate
} from "../src/blockchain/checkpoint-recovery.js";

const checkpoints: CheckpointCandidate[] = [
  {
    blockNumber: 100n,
    blockHash: "0xaaa",
    source: "checkpoint 100"
  },
  {
    blockNumber: 110n,
    blockHash: "0xbbb",
    source: "checkpoint 110"
  },
  {
    blockNumber: 120n,
    blockHash: "0xccc",
    source: "checkpoint 120"
  }
];

describe("Checkpoint recovery tests", () => {
  it("finds the latest checkpoint when it matches", async () => {
    const result = await findLastCommonCheckpoint(
      checkpoints,
      async (block) => ({
        100: "0xaaa",
        110: "0xbbb",
        120: "0xccc"
      }[block] ?? null)
    );

    assert.equal(result?.blockNumber, 120n);
  });

  it("falls back to an older matching checkpoint", async () => {
    const result = await findLastCommonCheckpoint(
      checkpoints,
      async (block) => ({
        100: "0xaaa",
        110: "0xbbb",
        120: "0xDIFFERENT"
      }[block] ?? null)
    );

    assert.equal(result?.blockNumber, 110n);
  });

  it("returns null when no checkpoint matches", async () => {
    const result = await findLastCommonCheckpoint(
      checkpoints,
      async () => "0xDIFFERENT"
    );

    assert.equal(result, null);
  });

  it("fails safely when a historical block cannot be retrieved", async () => {
    await assert.rejects(
      findLastCommonCheckpoint(
        checkpoints,
        async (block) => block === 120 ? "0xDIFFERENT" : null
      ),
      /Unable to retrieve canonical block 110/
    );
  });
});
