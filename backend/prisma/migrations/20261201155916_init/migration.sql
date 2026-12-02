-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('FUNDING', 'ACTIVE', 'FAILED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "onChainCampaignId" DECIMAL(78,0) NOT NULL,
    "creatorAddress" VARCHAR(42) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "fundingGoalWei" DECIMAL(78,0) NOT NULL,
    "totalRaisedWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "totalReleasedWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "totalRefundClaimedWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "contributorCount" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "refundClaimCount" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "fundingDeadline" BIGINT NOT NULL,
    "currentMilestone" INTEGER NOT NULL DEFAULT 0,
    "status" "CampaignStatus" NOT NULL DEFAULT 'FUNDING',
    "existsOnChain" BOOLEAN NOT NULL DEFAULT true,
    "createdBlock" BIGINT,
    "createdOnChainAt" TIMESTAMPTZ(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "onChainIndex" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" TEXT,
    "shareBps" INTEGER NOT NULL,
    "deadline" BIGINT NOT NULL,
    "votingEndsAt" BIGINT NOT NULL DEFAULT 0,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'PENDING',
    "votesForWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "votesAgainstWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "fundsAllocatedWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignContributor" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "walletAddress" VARCHAR(42) NOT NULL,
    "totalContributedWei" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "contributionCount" INTEGER NOT NULL DEFAULT 0,
    "firstContributionAt" TIMESTAMPTZ(3) NOT NULL,
    "lastContributionAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CampaignContributor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "chainEventId" TEXT NOT NULL,
    "contributorAddress" VARCHAR(42) NOT NULL,
    "amountWei" DECIMAL(78,0) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vote" (
    "id" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "chainEventId" TEXT NOT NULL,
    "voterAddress" VARCHAR(42) NOT NULL,
    "approve" BOOLEAN NOT NULL,
    "votingPowerWei" DECIMAL(78,0) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefundClaim" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "chainEventId" TEXT NOT NULL,
    "claimantAddress" VARCHAR(42) NOT NULL,
    "amountWei" DECIMAL(78,0) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RefundClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundRelease" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "milestoneId" TEXT,
    "chainEventId" TEXT NOT NULL,
    "recipientAddress" VARCHAR(42) NOT NULL,
    "amountWei" DECIMAL(78,0) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FundRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainEvent" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "transactionHash" VARCHAR(66) NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockHash" VARCHAR(66) NOT NULL,
    "eventName" VARCHAR(80) NOT NULL,
    "args" JSONB NOT NULL,
    "blockTimestamp" TIMESTAMPTZ(3) NOT NULL,
    "canonical" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IndexerState" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "lastProcessedBlock" BIGINT NOT NULL,
    "lastProcessedHash" VARCHAR(66),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "IndexerState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceRecord" (
    "id" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "submittedByAddress" VARCHAR(42) NOT NULL,
    "reference" TEXT NOT NULL,
    "contentHash" VARCHAR(128),
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" BIGINT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvidenceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Campaign_creatorAddress_idx" ON "Campaign"("creatorAddress");

-- CreateIndex
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

-- CreateIndex
CREATE INDEX "Campaign_createdAt_idx" ON "Campaign"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_chainId_contractAddress_onChainCampaignId_key" ON "Campaign"("chainId", "contractAddress", "onChainCampaignId");

-- CreateIndex
CREATE INDEX "Milestone_status_idx" ON "Milestone"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Milestone_campaignId_onChainIndex_key" ON "Milestone"("campaignId", "onChainIndex");

-- CreateIndex
CREATE INDEX "CampaignContributor_walletAddress_idx" ON "CampaignContributor"("walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignContributor_campaignId_walletAddress_key" ON "CampaignContributor"("campaignId", "walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_chainEventId_key" ON "Contribution"("chainEventId");

-- CreateIndex
CREATE INDEX "Contribution_campaignId_contributorAddress_idx" ON "Contribution"("campaignId", "contributorAddress");

-- CreateIndex
CREATE INDEX "Contribution_occurredAt_idx" ON "Contribution"("occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_chainEventId_key" ON "Vote"("chainEventId");

-- CreateIndex
CREATE INDEX "Vote_voterAddress_idx" ON "Vote"("voterAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_milestoneId_voterAddress_key" ON "Vote"("milestoneId", "voterAddress");

-- CreateIndex
CREATE UNIQUE INDEX "RefundClaim_chainEventId_key" ON "RefundClaim"("chainEventId");

-- CreateIndex
CREATE INDEX "RefundClaim_campaignId_claimantAddress_idx" ON "RefundClaim"("campaignId", "claimantAddress");

-- CreateIndex
CREATE UNIQUE INDEX "FundRelease_milestoneId_key" ON "FundRelease"("milestoneId");

-- CreateIndex
CREATE UNIQUE INDEX "FundRelease_chainEventId_key" ON "FundRelease"("chainEventId");

-- CreateIndex
CREATE INDEX "FundRelease_campaignId_idx" ON "FundRelease"("campaignId");

-- CreateIndex
CREATE INDEX "ChainEvent_chainId_contractAddress_blockNumber_idx" ON "ChainEvent"("chainId", "contractAddress", "blockNumber");

-- CreateIndex
CREATE INDEX "ChainEvent_eventName_idx" ON "ChainEvent"("eventName");

-- CreateIndex
CREATE UNIQUE INDEX "ChainEvent_chainId_transactionHash_logIndex_key" ON "ChainEvent"("chainId", "transactionHash", "logIndex");

-- CreateIndex
CREATE UNIQUE INDEX "IndexerState_chainId_contractAddress_key" ON "IndexerState"("chainId", "contractAddress");

-- CreateIndex
CREATE INDEX "EvidenceRecord_milestoneId_idx" ON "EvidenceRecord"("milestoneId");

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignContributor" ADD CONSTRAINT "CampaignContributor_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_chainEventId_fkey" FOREIGN KEY ("chainEventId") REFERENCES "ChainEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_chainEventId_fkey" FOREIGN KEY ("chainEventId") REFERENCES "ChainEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundClaim" ADD CONSTRAINT "RefundClaim_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundClaim" ADD CONSTRAINT "RefundClaim_chainEventId_fkey" FOREIGN KEY ("chainEventId") REFERENCES "ChainEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundRelease" ADD CONSTRAINT "FundRelease_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundRelease" ADD CONSTRAINT "FundRelease_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundRelease" ADD CONSTRAINT "FundRelease_chainEventId_fkey" FOREIGN KEY ("chainEventId") REFERENCES "ChainEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceRecord" ADD CONSTRAINT "EvidenceRecord_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE CASCADE ON UPDATE CASCADE;
