-- AlterTable
ALTER TABLE "ChainEvent" ADD COLUMN     "projectedAt" TIMESTAMPTZ(3),
ADD COLUMN     "projectionError" TEXT;
