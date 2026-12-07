import "dotenv/config";
import { isAddress } from "ethers";

import { prisma } from "../database/prisma.js";
import { escrowContract, contractAddress } from "./escrow.js";
import { getMilestones } from "./escrow.read.js";
import {
  getEventCampaignId,
  isCampaignEventBlocked
} from "./projection-queue.js";

const chainId = BigInt(process.env.CHAIN_ID ?? "11155111");
const address = contractAddress.toLowerCase();

const CAMPAIGN_STATUSES = [
  "FUNDING",
  "ACTIVE",
  "FAILED",
  "COMPLETED"
] as const;

const MILESTONE_STATUSES = [
  "PENDING",
  "SUBMITTED",
  "APPROVED",
  "REJECTED"
] as const;

type CampaignGetter = readonly [
  string,
  string,
  string,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  boolean
];

function requiredString(
  args: Record<string, unknown>,
  key: string
): string {
  const value = args[key];

  if (typeof value !== "string") {
    throw new Error(`Missing or invalid event argument: ${key}`);
  }

  return value;
}

function requiredAddress(
  args: Record<string, unknown>,
  key: string
): string {
  const value = requiredString(args, key);

  if (!isAddress(value)) {
    throw new Error(`Invalid wallet address in event argument: ${key}`);
  }

  return value.toLowerCase();
}

function requiredBoolean(
  args: Record<string, unknown>,
  key: string
): boolean {
  const value = args[key];

  if (typeof value !== "boolean") {
    throw new Error(`Missing or invalid boolean argument: ${key}`);
  }

  return value;
}

async function projectOneEvent(event: {
  id: string;
  eventName: string;
  args: unknown;
  blockNumber: bigint;
  blockTimestamp: Date;
}): Promise<boolean> {
  const args = event.args as Record<string, unknown>;

  const campaignId = BigInt(requiredString(args, "campaignId"));

  if (campaignId <= 0n) {
    throw new Error("Invalid campaign ID");
  }

  // Read the current authoritative state from the contract.
  const [rawResult, milestones] = await Promise.all([
    escrowContract.getFunction("campaigns").staticCall(campaignId),
    getMilestones(campaignId)
  ]);

  const raw = rawResult as unknown as CampaignGetter;

  if (!raw[12]) {
    throw new Error(`Campaign ${campaignId} does not exist on-chain`);
  }

  const campaignStatus = CAMPAIGN_STATUSES[Number(raw[11])];

  if (!campaignStatus) {
    throw new Error("Unknown campaign status returned by contract");
  }

  const projected = await prisma.$transaction(async (tx) => {
    // Prevent already-projected events from being processed again.
    const currentEvent = await tx.chainEvent.findUnique({
      where: { id: event.id },
      select: { projectedAt: true }
    });

    if (!currentEvent || currentEvent.projectedAt) {
      return false;
    }

    // Synchronize the campaign snapshot.
    const campaign = await tx.campaign.upsert({
      where: {
        chainId_contractAddress_onChainCampaignId: {
          chainId,
          contractAddress: address,
          onChainCampaignId: campaignId.toString()
        }
      },

      create: {
        chainId,
        contractAddress: address,
        onChainCampaignId: campaignId.toString(),

        creatorAddress: raw[0].toLowerCase(),
        title: raw[1],
        description: raw[2],

        fundingGoalWei: raw[3].toString(),
        totalRaisedWei: raw[4].toString(),
        totalReleasedWei: raw[5].toString(),
        totalRefundClaimedWei: raw[6].toString(),

        contributorCount: raw[7].toString(),
        refundClaimCount: raw[8].toString(),

        fundingDeadline: raw[9],
        currentMilestone: Number(raw[10]),

        status: campaignStatus,
        existsOnChain: raw[12],

        createdBlock: event.blockNumber,
        createdOnChainAt: event.blockTimestamp
      },

      update: {
        creatorAddress: raw[0].toLowerCase(),
        title: raw[1],
        description: raw[2],

        fundingGoalWei: raw[3].toString(),
        totalRaisedWei: raw[4].toString(),
        totalReleasedWei: raw[5].toString(),
        totalRefundClaimedWei: raw[6].toString(),

        contributorCount: raw[7].toString(),
        refundClaimCount: raw[8].toString(),

        fundingDeadline: raw[9],
        currentMilestone: Number(raw[10]),

        status: campaignStatus,
        existsOnChain: raw[12],

        lastSyncedAt: new Date()
      }
    });

    // Synchronize every milestone.
    const milestoneIds = new Map<number, string>();

    for (const milestone of milestones) {
      const index = Number(milestone.id);
      const status = MILESTONE_STATUSES.find(
        (item) => item === milestone.status
      );

      if (!status) {
        throw new Error(`Unknown milestone status: ${milestone.status}`);
      }

      const record = await tx.milestone.upsert({
        where: {
          campaignId_onChainIndex: {
            campaignId: campaign.id,
            onChainIndex: index
          }
        },

        create: {
          campaignId: campaign.id,
          onChainIndex: index,
          description: milestone.description,
          evidence: milestone.evidence || null,
          shareBps: Number(milestone.shareBps),
          deadline: BigInt(milestone.deadline),
          votingEndsAt: BigInt(milestone.votingEndsAt),
          status,
          votesForWei: milestone.votesForWei,
          votesAgainstWei: milestone.votesAgainstWei,
          fundsAllocatedWei: milestone.fundsAllocatedWei
        },

        update: {
          description: milestone.description,
          evidence: milestone.evidence || null,
          shareBps: Number(milestone.shareBps),
          deadline: BigInt(milestone.deadline),
          votingEndsAt: BigInt(milestone.votingEndsAt),
          status,
          votesForWei: milestone.votesForWei,
          votesAgainstWei: milestone.votesAgainstWei,
          fundsAllocatedWei: milestone.fundsAllocatedWei
        }
      });

      milestoneIds.set(index, record.id);
    }

    // Project event-specific transaction records.
    switch (event.eventName) {
      case "ContributionReceived": {
        const contributor = requiredAddress(args, "contributor");
        const amountWei = BigInt(requiredString(args, "amount"));

        if (amountWei <= 0n) {
          throw new Error("Invalid contribution amount");
        }

        const inserted = await tx.contribution.createMany({
          data: [{
            campaignId: campaign.id,
            chainEventId: event.id,
            contributorAddress: contributor,
            amountWei: amountWei.toString(),
            occurredAt: event.blockTimestamp
          }],
          skipDuplicates: true
        });

        // Only update the aggregate when a new contribution was inserted.
        if (inserted.count === 1) {
          await tx.campaignContributor.upsert({
            where: {
              campaignId_walletAddress: {
                campaignId: campaign.id,
                walletAddress: contributor
              }
            },

            create: {
              campaignId: campaign.id,
              walletAddress: contributor,
              totalContributedWei: amountWei.toString(),
              contributionCount: 1,
              firstContributionAt: event.blockTimestamp,
              lastContributionAt: event.blockTimestamp
            },

            update: {
              totalContributedWei: {
                increment: amountWei.toString()
              },
              contributionCount: {
                increment: 1
              },
              lastContributionAt: event.blockTimestamp
            }
          });
        }

        break;
      }

      case "VoteCast": {
        const milestoneIndex = Number(
          requiredString(args, "milestoneId")
        );

        const milestoneId = milestoneIds.get(milestoneIndex);

        if (!milestoneId) {
          throw new Error("Vote references an unknown milestone");
        }

        const voter = requiredAddress(args, "voter");

        await tx.vote.createMany({
          data: [{
            milestoneId,
            chainEventId: event.id,
            voterAddress: voter,
            approve: requiredBoolean(args, "approved"),
            votingPowerWei: requiredString(args, "votingPower"),
            occurredAt: event.blockTimestamp
          }],
          skipDuplicates: true
        });

        break;
      }

      case "RefundClaimed": {
        await tx.refundClaim.createMany({
          data: [{
            campaignId: campaign.id,
            chainEventId: event.id,
            claimantAddress: requiredAddress(args, "contributor"),
            amountWei: requiredString(args, "amount"),
            occurredAt: event.blockTimestamp
          }],
          skipDuplicates: true
        });

        break;
      }

      case "FundsReleased": {
        // The contract releases milestones sequentially.
        // Count earlier releases to determine this milestone's index.
        const previousReleaseCount = await tx.fundRelease.count({
          where: { campaignId: campaign.id }
        });

        const milestoneId = milestoneIds.get(previousReleaseCount);

        if (!milestoneId) {
          throw new Error(
            `Unable to associate fund release with milestone ${previousReleaseCount}`
          );
        }

        // Upsert also repairs an existing release whose milestoneId was null.
        await tx.fundRelease.upsert({
          where: { chainEventId: event.id },
          create: {
            campaignId: campaign.id,
            chainEventId: event.id,
            milestoneId,
            recipientAddress: requiredAddress(args, "recipient"),
            amountWei: requiredString(args, "amount"),
            occurredAt: event.blockTimestamp
          },
          update: {
            milestoneId,
            recipientAddress: requiredAddress(args, "recipient"),
            amountWei: requiredString(args, "amount"),
            occurredAt: event.blockTimestamp
          }
        });

        break;
      }

      case "MilestoneSubmitted": {
        const milestoneIndex = Number(
          requiredString(args, "milestoneId")
        );

        const milestoneId = milestoneIds.get(milestoneIndex);

        if (!milestoneId) {
          throw new Error("Evidence references an unknown milestone");
        }

        await tx.evidenceRecord.upsert({
          where: {
            chainEventId: event.id
          },
          create: {
            milestoneId,
            chainEventId: event.id,
            submittedByAddress: campaign.creatorAddress,
            reference: requiredString(args, "evidence")
          },
          update: {
            milestoneId,
            submittedByAddress: campaign.creatorAddress,
            reference: requiredString(args, "evidence")
          }
        });

        break;
      }

      case "CampaignCreated":
      case "CampaignActivated":
      case "CampaignFailed":
      case "CampaignCompleted":
      case "MilestoneApproved":
      case "MilestoneRejected":
        break;

      default:
        throw new Error(`Unsupported event type: ${event.eventName}`);
    }

    // Mark the event as projected only after all database updates succeed.
    await tx.chainEvent.update({
      where: { id: event.id },
      data: {
        projectedAt: new Date(),
        projectionError: null
      }
    });

    return true;
  });

  return projected;
}

type PendingProjectionEvent = {
  id: string;
  eventName: string;
  args: unknown;
  blockNumber: bigint;
  blockTimestamp: Date;
  logIndex: number;
};

export async function projectPendingEvents() {
  let projectedCount = 0;
  let newlyFailed = 0;

  // A failed event blocks later events from that campaign
  // during this cycle, but does not block unrelated campaigns.
  const blockedCampaignIds = new Set<string>();

  // Keyset pagination prevents failed events from being fetched
  // repeatedly in the same cycle.
  let cursorBlockNumber: bigint | null = null;
  let cursorLogIndex = -1;

  while (true) {
    const events: PendingProjectionEvent[] =
      await prisma.chainEvent.findMany({
        where: {
          chainId,
          contractAddress: address,
          canonical: true,
          projectedAt: null,
          ...(cursorBlockNumber !== null
            ? {
                OR: [
                  { blockNumber: { gt: cursorBlockNumber } },
                  {
                    blockNumber: cursorBlockNumber,
                    logIndex: { gt: cursorLogIndex }
                  }
                ]
              }
            : {})
        },
        select: {
          id: true,
          eventName: true,
          args: true,
          blockNumber: true,
          blockTimestamp: true,
          logIndex: true
        },
        orderBy: [
          { blockNumber: "asc" },
          { logIndex: "asc" }
        ],
        take: 50
      });

    if (events.length === 0) {
      break;
    }

    for (const event of events) {
      cursorBlockNumber = event.blockNumber;
      cursorLogIndex = event.logIndex;

      const campaignId = getEventCampaignId(event.args);

      if (isCampaignEventBlocked(event.args, blockedCampaignIds)) {
        continue;
      }

      try {
        const projected = await projectOneEvent(event);

        if (projected) {
          projectedCount++;

          console.log(
            `Projected ${event.eventName} | Block ${event.blockNumber}`
          );
        }
      } catch (error) {
        newlyFailed++;

        if (campaignId !== null) {
          blockedCampaignIds.add(campaignId);
        }

        const message = error instanceof Error
          ? error.message
          : String(error);

        await prisma.chainEvent.update({
          where: { id: event.id },
          data: { projectionError: message }
        });

        console.error(
          `Projection deferred: ${event.eventName} | ` +
          `Block ${event.blockNumber} | Campaign ${campaignId ?? "unknown"}`
        );
        console.error(message);
      }
    }
  }

  const [totalEvents, completedEvents, failedEvents, campaignCount] =
    await Promise.all([
      prisma.chainEvent.count({
        where: { chainId, contractAddress: address, canonical: true }
      }),
      prisma.chainEvent.count({
        where: {
          chainId,
          contractAddress: address,
          canonical: true,
          projectedAt: { not: null }
        }
      }),
      prisma.chainEvent.count({
        where: {
          chainId,
          contractAddress: address,
          canonical: true,
          projectionError: { not: null }
        }
      }),
      prisma.campaign.count({
        where: { chainId, contractAddress: address }
      })
    ]);

  return {
    newlyProjected: projectedCount,
    newlyFailed,
    totalEvents,
    completedEvents,
    failedEvents,
    campaigns: campaignCount
  };
}
