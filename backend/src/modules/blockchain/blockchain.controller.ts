import type { Request, Response } from "express";
import { isAddress } from "ethers";

import {
  getCampaignCount,
  getCampaign,
  getMilestones,
  getContribution,
  hasVoted
} from "../../blockchain/escrow.read.js";

function getSingleParam(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function isPositiveIntegerString(
  value: unknown
): value is string {
  return typeof value === "string" &&
    /^[1-9]\d*$/.test(value);
}

function isNonNegativeIntegerString(
  value: unknown
): value is string {
  return typeof value === "string" &&
    /^\d+$/.test(value);
}

export async function campaignCount(
  _req: Request,
  res: Response
) {
  try {
    const count = await getCampaignCount();

    return res.status(200).json({
      campaignCount: count
    });
  } catch (error) {
    console.error("Campaign count error:", error);

    return res.status(502).json({
      error: "Unable to retrieve campaign count"
    });
  }
}

export async function campaignDetails(
  req: Request,
  res: Response
) {
  const id = getSingleParam(req.params.id);

  if (!isPositiveIntegerString(id)) {
    return res.status(400).json({
      error: "Invalid campaign ID"
    });
  }

  try {
    const campaignId = BigInt(id);

    const [campaign, milestones] = await Promise.all([
      getCampaign(campaignId),
      getMilestones(campaignId)
    ]);

    return res.status(200).json({
      campaign,
      milestones
    });
  } catch (error) {
    console.error("Campaign retrieval error:", error);

    return res.status(502).json({
      error: "Unable to retrieve campaign from blockchain"
    });
  }
}

export async function contributorBalance(
  req: Request,
  res: Response
) {
  const id = getSingleParam(req.params.id);
  const wallet = getSingleParam(req.params.wallet);

  if (
    !isPositiveIntegerString(id) ||
    !wallet ||
    !isAddress(wallet)
  ) {
    return res.status(400).json({
      error: "Invalid campaign ID or wallet address"
    });
  }

  try {
    const contributionWei = await getContribution(
      BigInt(id),
      wallet
    );

    return res.status(200).json({
      campaignId: id,
      wallet,
      contributionWei
    });
  } catch (error) {
    console.error("Contribution retrieval error:", error);

    return res.status(502).json({
      error: "Unable to retrieve contribution"
    });
  }
}

export async function contributorVoteStatus(
  req: Request,
  res: Response
) {
  const id = getSingleParam(req.params.id);
  const milestoneId = getSingleParam(req.params.milestoneId);
  const wallet = getSingleParam(req.params.wallet);

  if (
    !isPositiveIntegerString(id) ||
    !isNonNegativeIntegerString(milestoneId) ||
    !wallet ||
    !isAddress(wallet)
  ) {
    return res.status(400).json({
      error: "Invalid campaign, milestone or wallet"
    });
  }

  try {
    const voted = await hasVoted(
      BigInt(id),
      BigInt(milestoneId),
      wallet
    );

    return res.status(200).json({
      campaignId: id,
      milestoneId,
      wallet,
      hasVoted: voted
    });
  } catch (error) {
    console.error("Vote status error:", error);

    return res.status(502).json({
      error: "Unable to retrieve vote status"
    });
  }
}
