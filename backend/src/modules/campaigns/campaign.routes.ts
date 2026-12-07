import { Router } from "express";

import {
  getAllCampaigns,
  getCampaignDetails,
  getCampaignContributors,
  getCampaignActivityFeed,
  getMilestoneEvidenceRecords,
  getWalletContributions
} from "./campaign.controller.js";

const router = Router();

router.get("/", getAllCampaigns);
router.get("/wallet/:walletAddress/contributions", getWalletContributions);
router.get("/:id", getCampaignDetails);
router.get("/:id/contributors", getCampaignContributors);
router.get("/:id/activity", getCampaignActivityFeed);
router.get("/:id/milestones/:milestoneId/evidence", getMilestoneEvidenceRecords);

export default router;
