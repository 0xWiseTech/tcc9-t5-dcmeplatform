CREATE TABLE "CampaignCoverImage" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "onChainCampaignId" DECIMAL(78,0) NOT NULL,
    "creatorAddress" VARCHAR(42) NOT NULL,
    "objectKey" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "contentHash" VARCHAR(64) NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CampaignCoverImage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CampaignCoverImage_objectKey_key"
    ON "CampaignCoverImage"("objectKey");

CREATE UNIQUE INDEX "CampaignCoverImage_campaign_key"
    ON "CampaignCoverImage"("chainId", "contractAddress", "onChainCampaignId");

CREATE INDEX "CampaignCoverImage_creatorAddress_idx"
    ON "CampaignCoverImage"("creatorAddress");


CREATE TABLE "CampaignMilestonePhoto" (
    "id" TEXT NOT NULL,
    "chainId" BIGINT NOT NULL,
    "contractAddress" VARCHAR(42) NOT NULL,
    "onChainCampaignId" DECIMAL(78,0) NOT NULL,
    "milestoneIndex" INTEGER NOT NULL,
    "creatorAddress" VARCHAR(42) NOT NULL,
    "objectKey" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "contentHash" VARCHAR(64) NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignMilestonePhoto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CampaignMilestonePhoto_objectKey_key"
    ON "CampaignMilestonePhoto"("objectKey");

CREATE UNIQUE INDEX "CampaignMilestonePhoto_image_key"
    ON "CampaignMilestonePhoto"("chainId", "contractAddress", "onChainCampaignId", "milestoneIndex", "contentHash");

CREATE INDEX "CampaignMilestonePhoto_milestone_idx"
    ON "CampaignMilestonePhoto"("chainId", "contractAddress", "onChainCampaignId", "milestoneIndex");

CREATE INDEX "CampaignMilestonePhoto_creatorAddress_idx"
    ON "CampaignMilestonePhoto"("creatorAddress");
