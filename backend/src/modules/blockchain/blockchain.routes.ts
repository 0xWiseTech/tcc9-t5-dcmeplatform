import { Router } from "express";

import {
  campaignCount,
  campaignDetails,
  contributorBalance,
  contributorVoteStatus
} from "./blockchain.controller.js";

const router = Router();

router.get("/campaign-count", campaignCount);

router.get("/campaigns/:id", campaignDetails);

router.get(
  "/campaigns/:id/contributions/:wallet",
  contributorBalance
);

router.get(
  "/campaigns/:id/milestones/:milestoneId/votes/:wallet",
  contributorVoteStatus
);

export default router;
