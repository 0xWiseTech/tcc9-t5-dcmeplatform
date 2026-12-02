/*
  Warnings:

  - A unique constraint covering the columns `[chainId,contractAddress,blockNumber,blockHash]` on the table `IndexerCheckpoint` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "IndexerCheckpoint_chainId_contractAddress_blockNumber_key";

-- CreateIndex
CREATE UNIQUE INDEX "IndexerCheckpoint_chainId_contractAddress_blockNumber_block_key" ON "IndexerCheckpoint"("chainId", "contractAddress", "blockNumber", "blockHash");
