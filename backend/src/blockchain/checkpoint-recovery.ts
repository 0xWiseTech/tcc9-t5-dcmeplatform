export type CheckpointCandidate = {
  blockNumber: bigint;
  blockHash: string;
  source: string;
};

export async function findLastCommonCheckpoint(
  candidates: readonly CheckpointCandidate[],
  getCanonicalHash: (blockNumber: number) => Promise<string | null>
): Promise<CheckpointCandidate | null> {
  const ordered = [...candidates].sort((a, b) =>
    a.blockNumber > b.blockNumber ? -1 :
    a.blockNumber < b.blockNumber ? 1 : 0
  );

  for (const candidate of ordered) {
    const blockNumber = Number(candidate.blockNumber);

    if (!Number.isSafeInteger(blockNumber) || blockNumber < 0) {
      throw new Error("Invalid checkpoint block number");
    }

    const canonicalHash = await getCanonicalHash(blockNumber);

    if (!canonicalHash) {
      throw new Error(
        `Unable to retrieve canonical block ${blockNumber}. ` +
        "Checkpoint verification cannot safely continue."
      );
    }

    if (
      canonicalHash.toLowerCase() === candidate.blockHash.toLowerCase()
    ) {
      return candidate;
    }
  }

  return null;
}
