/*
  Warnings:

  - A unique constraint covering the columns `[chainEventId]` on the table `EvidenceRecord` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "EvidenceRecord" ADD COLUMN     "chainEventId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceRecord_chainEventId_key" ON "EvidenceRecord"("chainEventId");

-- AddForeignKey
ALTER TABLE "EvidenceRecord" ADD CONSTRAINT "EvidenceRecord_chainEventId_fkey" FOREIGN KEY ("chainEventId") REFERENCES "ChainEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
