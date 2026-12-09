import type { Request, Response } from "express";
import { isAddress } from "ethers";
import {
  listCampaigns,
  getCampaignById,
  listCampaignContributors,
  getCampaignActivity,
  getMilestoneEvidence,
  listWalletContributions
} from "./campaign.service.js";

import { requestBlockchainSync } from "../../blockchain/sync-on-demand.js";

function getQueryString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export async function getAllCampaigns(
  req: Request,
  res: Response
) {
  const pageValue = getQueryString(req.query.page);
  const limitValue = getQueryString(req.query.limit);

  const page = pageValue === undefined ? 1 : Number(pageValue);
  const limit = limitValue === undefined ? 20 : Number(limitValue);

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({
      error: "Invalid pagination parameters. Page must be positive and limit must be between 1 and 100."
    });
  }

  try {
    // Trigger background synchronization without delaying the API response.
    requestBlockchainSync();

    const result = await listCampaigns(page, limit);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Campaign listing error:", error);

    return res.status(500).json({
      error: "Unable to retrieve campaigns"
    });
  }
}

export async function getCampaignDetails(
  req: Request,
  res: Response
) {
  const id = req.params.id;

  if (typeof id !== "string" || !/^[1-9]\d*$/.test(id)) {
    return res.status(400).json({
      error: "Invalid campaign ID"
    });
  }

  try {
    const campaign = await getCampaignById(id);

    if (!campaign) {
      return res.status(404).json({
        error: "Campaign not found"
      });
    }

    return res.status(200).json({
      data: campaign
    });
  } catch (error) {
    console.error("Campaign details error:", error);

    return res.status(500).json({
      error: "Unable to retrieve campaign"
    });
  }
}

export async function getCampaignContributors(
  req: Request,
  res: Response
) {
  const id = req.params.id;

  const pageValue = getQueryString(req.query.page);
  const limitValue = getQueryString(req.query.limit);

  const page = pageValue === undefined ? 1 : Number(pageValue);
  const limit = limitValue === undefined ? 20 : Number(limitValue);

  if (
    typeof id !== "string" ||
    !/^[1-9]\d*$/.test(id) ||
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({
      error: "Invalid campaign ID or pagination parameters"
    });
  }

  try {
    const result = await listCampaignContributors(id, page, limit);

    if (!result) {
      return res.status(404).json({
        error: "Campaign not found"
      });
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Contributor listing error:", error);

    return res.status(500).json({
      error: "Unable to retrieve campaign contributors"
    });
  }
}

export async function getCampaignActivityFeed(
  req: Request,
  res: Response
) {
  const id = req.params.id;

  const pageValue = getQueryString(req.query.page);
  const limitValue = getQueryString(req.query.limit);

  const page = pageValue === undefined ? 1 : Number(pageValue);
  const limit = limitValue === undefined ? 20 : Number(limitValue);

  if (
    typeof id !== "string" ||
    !/^[1-9]\d*$/.test(id) ||
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({
      error: "Invalid campaign ID or pagination parameters"
    });
  }

  try {
    const result = await getCampaignActivity(id, page, limit);

    if (!result) {
      return res.status(404).json({
        error: "Campaign not found"
      });
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Campaign activity error:", error);

    return res.status(500).json({
      error: "Unable to retrieve campaign activity"
    });
  }
}

export async function getMilestoneEvidenceRecords(
  req: Request,
  res: Response
) {
  const id = req.params.id;
  const milestoneId = req.params.milestoneId;

  if (
    typeof id !== "string" ||
    !/^[1-9]\d*$/.test(id) ||
    typeof milestoneId !== "string" ||
    !/^\d+$/.test(milestoneId) ||
    !Number.isSafeInteger(Number(milestoneId))
  ) {
    return res.status(400).json({
      error: "Invalid campaign ID or milestone ID"
    });
  }

  try {
    const result = await getMilestoneEvidence(
      id,
      Number(milestoneId)
    );

    if (!result) {
      return res.status(404).json({
        error: "Campaign or milestone not found"
      });
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error("Milestone evidence retrieval error:", error);

    return res.status(500).json({
      error: "Unable to retrieve milestone evidence"
    });
  }
}


export async function getWalletContributions(
  req: Request,
  res: Response
) {
  const walletAddress = req.params.walletAddress;

  const pageValue = getQueryString(req.query.page);
  const limitValue = getQueryString(req.query.limit);

  const page = pageValue === undefined ? 1 : Number(pageValue);
  const limit = limitValue === undefined ? 20 : Number(limitValue);

  if (
    typeof walletAddress !== "string" ||
    !isAddress(walletAddress) ||
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({
      error: "Invalid wallet address or pagination parameters"
    });
  }

  try {
    const result = await listWalletContributions(
      walletAddress.toLowerCase(),
      page,
      limit
    );

    return res.status(200).json(result);
  } catch (error) {
    console.error("Wallet contributions error:", error);

    return res.status(500).json({
      error: "Unable to retrieve wallet contributions"
    });
  }
}
