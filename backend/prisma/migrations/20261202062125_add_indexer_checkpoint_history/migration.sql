/*
  Warnings:

  - A unique constraint covering the columns `[chainId,transactionHash,logIndex,blockHash]` on the table `ChainEvent` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "ChainEvent_chainId_transactionHash_logIndex_key";

-- CreateTable
CREATE TABLE "IndexerCheckpoint" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockHash" VARCHAR(66) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IndexerCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IndexerCheckpoint_chainId_contractAddress_blockNumber_key" ON "IndexerCheckpoint"("chainId", "contractAddress", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ChainEvent_chainId_transactionHash_logIndex_blockHash_key" ON "ChainEvent"("chainId", "transactionHash", "logIndex", "blockHash");
