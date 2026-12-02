import { escrowContract } from "./escrow.js";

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

type CampaignResult = readonly [
  string,
  string,
  string,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint
];

type MilestoneResult = readonly [
  string,
  string,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint
];

export async function getCampaignCount(): Promise<string> {
  const result = await escrowContract
    .getFunction("campaignCount")
    .staticCall();

  return result.toString();
}

export async function getCampaign(campaignId: bigint) {
  const result = await escrowContract
    .getFunction("getCampaign")
    .staticCall(campaignId) as unknown as CampaignResult;

  const statusIndex = Number(result[8]);

  return {
    id: campaignId.toString(),
    creator: result[0],
    title: result[1],
    description: result[2],
    fundingGoalWei: result[3].toString(),
    totalRaisedWei: result[4].toString(),
    totalReleasedWei: result[5].toString(),
    fundingDeadline: result[6].toString(),
    currentMilestone: result[7].toString(),
    status: CAMPAIGN_STATUSES[statusIndex] ?? "UNKNOWN"
  };
}

export async function getMilestones(campaignId: bigint) {
  const result = await escrowContract
    .getFunction("getMilestones")
    .staticCall(campaignId) as unknown as readonly MilestoneResult[];

  return result.map((milestone, index) => {
    const statusIndex = Number(milestone[5]);

    return {
      id: index,
      description: milestone[0],
      evidence: milestone[1],
      shareBps: milestone[2].toString(),
      deadline: milestone[3].toString(),
      votingEndsAt: milestone[4].toString(),
      status: MILESTONE_STATUSES[statusIndex] ?? "UNKNOWN",
      votesForWei: milestone[6].toString(),
      votesAgainstWei: milestone[7].toString(),
      fundsAllocatedWei: milestone[8].toString()
    };
  });
}

export async function getContribution(
  campaignId: bigint,
  walletAddress: string
): Promise<string> {
  const result = await escrowContract
    .getFunction("getContribution")
    .staticCall(campaignId, walletAddress);

  return result.toString();
}

export async function hasVoted(
  campaignId: bigint,
  milestoneId: bigint,
  walletAddress: string
): Promise<boolean> {
  return await escrowContract
    .getFunction("hasVoted")
    .staticCall(campaignId, milestoneId, walletAddress);
}
