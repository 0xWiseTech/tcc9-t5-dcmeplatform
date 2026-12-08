import { prisma } from "../../database/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { contractAddress } from "../../blockchain/escrow.js";

const chainId = BigInt(process.env.CHAIN_ID ?? "11155111");

const campaignInclude = {
  milestones: {
    orderBy: {
      onChainIndex: "asc" as const
    }
  },
  _count: {
    select: {
      contributors: true
    }
  }
};

type CampaignWithRelations = Prisma.CampaignGetPayload<{
  include: typeof campaignInclude
}>;

function serializeCampaign(
  campaign: CampaignWithRelations,
  coverImageUrl: string | null = null
) {
  return {
    id: campaign.id,
    campaignId: campaign.onChainCampaignId.toString(),
    chainId: campaign.chainId.toString(),
    contractAddress: campaign.contractAddress,

    creatorAddress: campaign.creatorAddress,
    title: campaign.title,
    description: campaign.description,
    coverImageUrl,

    fundingGoalWei: campaign.fundingGoalWei.toString(),
    totalRaisedWei: campaign.totalRaisedWei.toString(),
    totalReleasedWei: campaign.totalReleasedWei.toString(),
    totalRefundClaimedWei: campaign.totalRefundClaimedWei.toString(),

    contributorCount: campaign.contributorCount.toString(),
    refundClaimCount: campaign.refundClaimCount.toString(),

    fundingDeadline: campaign.fundingDeadline.toString(),
    currentMilestone: campaign.currentMilestone,
    status: campaign.status,

    milestones: campaign.milestones.map((milestone) => ({
      id: milestone.onChainIndex,
      description: milestone.description,
      evidence: milestone.evidence,
      shareBps: milestone.shareBps,
      deadline: milestone.deadline.toString(),
      votingEndsAt: milestone.votingEndsAt.toString(),
      status: milestone.status,
      votesForWei: milestone.votesForWei.toString(),
      votesAgainstWei: milestone.votesAgainstWei.toString(),
      fundsAllocatedWei: milestone.fundsAllocatedWei.toString()
    })),

    contributorCountIndexed: campaign._count.contributors,

    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
    lastSyncedAt: campaign.lastSyncedAt
  };
}

async function serializeCampaigns(campaigns: CampaignWithRelations[]) {
  if (campaigns.length === 0) return [];

  const coverImages = await prisma.campaignCoverImage.findMany({
    where: {
      chainId,
      contractAddress: contractAddress.toLowerCase(),
      onChainCampaignId: {
        in: campaigns.map((campaign) => campaign.onChainCampaignId)
      }
    },
    select: {
      onChainCampaignId: true,
      reference: true
    }
  });

  const coverByCampaignId = new Map(
    coverImages.map((image) => [
      image.onChainCampaignId.toString(),
      image.reference
    ])
  );

  return campaigns.map((campaign) =>
    serializeCampaign(
      campaign,
      coverByCampaignId.get(campaign.onChainCampaignId.toString()) ?? null
    )
  );
}

export async function listCampaigns(page: number, limit: number) {
  const where = {
    chainId,
    contractAddress: contractAddress.toLowerCase()
  };

  const [campaigns, total] = await prisma.$transaction([
    prisma.campaign.findMany({
      where,
      include: campaignInclude,
      orderBy: {
        createdAt: "desc"
      },
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.campaign.count({ where })
  ]);

  return {
    data: await serializeCampaigns(campaigns),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

export async function getCampaignById(campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      chainId,
      contractAddress: contractAddress.toLowerCase(),
      onChainCampaignId: campaignId
    },
    include: campaignInclude
  });

  if (!campaign) {
    return null;
  }

  const [serializedCampaign] = await serializeCampaigns([campaign]);
  return serializedCampaign;
}

export async function listCampaignContributors(
  campaignId: string,
  page: number,
  limit: number
) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      chainId,
      contractAddress: contractAddress.toLowerCase(),
      onChainCampaignId: campaignId
    },
    select: { id: true }
  });

  if (!campaign) return null;

  const where = {
    campaignId: campaign.id
  };

  const [contributors, total] = await prisma.$transaction([
    prisma.campaignContributor.findMany({
      where,
      orderBy: [
        { totalContributedWei: "desc" },
        { walletAddress: "asc" }
      ],
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.campaignContributor.count({ where })
  ]);

  return {
    data: contributors.map((item) => ({
      walletAddress: item.walletAddress,
      totalContributedWei: item.totalContributedWei.toString(),
      contributionCount: item.contributionCount,
      firstContributionAt: item.firstContributionAt,
      lastContributionAt: item.lastContributionAt
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

export async function getCampaignActivity(
  campaignId: string,
  page: number,
  limit: number
) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      chainId,
      contractAddress: contractAddress.toLowerCase(),
      onChainCampaignId: campaignId
    },
    select: { id: true }
  });

  if (!campaign) return null;

  const where = {
    chainId,
    contractAddress: contractAddress.toLowerCase(),
    canonical: true,
    args: {
      path: ["campaignId"],
      equals: campaignId
    }
  };

  const [events, total] = await prisma.$transaction([
    prisma.chainEvent.findMany({
      where,
      orderBy: [
        { blockNumber: "desc" },
        { logIndex: "desc" }
      ],
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.chainEvent.count({ where })
  ]);

  return {
    data: events.map((event) => ({
      eventName: event.eventName,
      transactionHash: event.transactionHash,
      logIndex: event.logIndex,
      blockNumber: event.blockNumber.toString(),
      blockTimestamp: event.blockTimestamp,
      args: event.args
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

export async function getMilestoneEvidence(
  campaignId: string,
  milestoneIndex: number
) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      chainId,
      contractAddress: contractAddress.toLowerCase(),
      onChainCampaignId: campaignId
    },
    select: { id: true }
  });

  if (!campaign) return null;

  const milestone = await prisma.milestone.findFirst({
    where: {
      campaignId: campaign.id,
      onChainIndex: milestoneIndex
    },
    select: {
      id: true,
      onChainIndex: true,
      description: true
    }
  });

  if (!milestone) return null;

  const [records, photos] = await prisma.$transaction([
    prisma.evidenceRecord.findMany({
      where: {
        milestoneId: milestone.id,
        OR: [
          {
            chainEvent: {
              is: {
                chainId,
                contractAddress: contractAddress.toLowerCase(),
                canonical: true
              }
            }
          },
          { chainEventId: null }
        ]
      },
      include: {
        chainEvent: {
          select: {
            eventName: true,
            transactionHash: true,
            logIndex: true,
            blockNumber: true,
            blockTimestamp: true
          }
        }
      },
      orderBy: { createdAt: "desc" }
    }),

    prisma.campaignMilestonePhoto.findMany({
      where: {
        chainId,
        contractAddress: contractAddress.toLowerCase(),
        onChainCampaignId: campaignId,
        milestoneIndex
      },
      orderBy: { createdAt: "desc" }
    })
  ]);

  const data = [
    ...records.map((record) => ({
      id: record.id,
      submittedByAddress: record.submittedByAddress,
      reference: record.reference,
      contentHash: record.contentHash,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes?.toString() ?? null,
      createdAt: record.createdAt,
      eventName: record.chainEvent?.eventName ?? null,
      transactionHash: record.chainEvent?.transactionHash ?? null,
      logIndex: record.chainEvent?.logIndex ?? null,
      blockNumber: record.chainEvent?.blockNumber.toString() ?? null,
      blockTimestamp: record.chainEvent?.blockTimestamp ?? null,
      mediaType: record.chainEvent ? "onchain" : "evidence"
    })),
    ...photos.map((photo) => ({
      id: photo.id,
      submittedByAddress: photo.creatorAddress,
      reference: photo.reference,
      contentHash: photo.contentHash,
      fileName: photo.fileName,
      mimeType: photo.mimeType,
      sizeBytes: photo.sizeBytes.toString(),
      createdAt: photo.createdAt,
      eventName: null,
      transactionHash: null,
      logIndex: null,
      blockNumber: null,
      blockTimestamp: null,
      mediaType: "photo"
    }))
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return {
    campaignId,
    milestone: {
      id: milestone.onChainIndex,
      description: milestone.description
    },
    data
  };
}

export async function listWalletContributions(
  walletAddress: string,
  page: number,
  limit: number
) {
  const where = {
    walletAddress: walletAddress.toLowerCase(),
    campaign: {
      is: {
        chainId,
        contractAddress: contractAddress.toLowerCase()
      }
    }
  };

  const [records, total] = await prisma.$transaction([
    prisma.campaignContributor.findMany({
      where,
      include: {
        campaign: {
          include: campaignInclude
        }
      },
      orderBy: {
        lastContributionAt: "desc"
      },
      skip: (page - 1) * limit,
      take: limit
    }),

    prisma.campaignContributor.count({ where })
  ]);

  const serializedCampaigns = await serializeCampaigns(
    records.map((record) => record.campaign)
  );

  return {
    data: records.map((record, index) => ({
      ...serializedCampaigns[index],
      contribution: {
        walletAddress: record.walletAddress,
        totalContributedWei: record.totalContributedWei.toString(),
        contributionCount: record.contributionCount,
        firstContributionAt: record.firstContributionAt,
        lastContributionAt: record.lastContributionAt
      }
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}
