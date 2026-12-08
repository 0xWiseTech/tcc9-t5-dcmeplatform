import type { Request, Response } from "express";
import {
  uploadCampaignCover,
  uploadMilestonePhotos
} from "./media.service.js";

function validCampaignId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}

function errorResponse(error: unknown, res: Response) {
  const message =
    error instanceof Error ? error.message : "Media upload failed.";

  if (message.includes("not indexed yet")) {
    return res.status(409).json({ error: message });
  }

  if (
    message.includes("Only the campaign creator") ||
    message.includes("not authorized")
  ) {
    return res.status(403).json({ error: message });
  }

  if (
    message.includes("Campaign does not exist")
  ) {
    return res.status(404).json({ error: message });
  }

  if (
    message.includes("Storage is not configured") ||
    message.includes("endpoint is missing")
  ) {
    console.error("Media storage configuration error:", error);
    return res.status(503).json({ error: "Media storage is unavailable." });
  }

  if (
    message.includes("expired") ||
    message.includes("signature") ||
    message.includes("wallet") ||
    message.includes("image") ||
    message.includes("milestone") ||
    message.includes("Upload between") ||
    message.includes("Only JPEG") ||
    message.includes("Invalid") ||
    message.includes("Submit the")
  ) {
    return res.status(400).json({ error: message });
  }

  console.error("Media upload error:", error);
  return res.status(500).json({ error: "Unable to upload media." });
}

export async function uploadCampaignCoverHandler(
  req: Request,
  res: Response
) {
  const campaignId = req.params.id;

  if (!validCampaignId(campaignId)) {
    return res.status(400).json({ error: "Invalid campaign ID." });
  }

  if (!req.file) {
    return res.status(400).json({ error: "Select a campaign cover image." });
  }

  const { issuedAt, signature } = req.body ?? {};

  if (
    typeof issuedAt !== "string" ||
    typeof signature !== "string"
  ) {
    return res.status(400).json({
      error: "Wallet authorization is required."
    });
  }

  try {
    const result = await uploadCampaignCover(
      campaignId,
      {
        buffer: req.file.buffer,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size
      },
      issuedAt,
      signature
    );

    return res.status(201).json({
      message: "Campaign cover uploaded successfully.",
      data: result
    });
  } catch (error) {
    return errorResponse(error, res);
  }
}

export async function uploadMilestonePhotosHandler(
  req: Request,
  res: Response
) {
  const campaignId = req.params.id;
  const milestoneValue = req.params.milestoneId;

  if (
    !validCampaignId(campaignId) ||
    typeof milestoneValue !== "string" ||
    !/^\d+$/.test(milestoneValue) ||
    !Number.isSafeInteger(Number(milestoneValue))
  ) {
    return res.status(400).json({
      error: "Invalid campaign ID or milestone index."
    });
  }

  const files = req.files as Express.Multer.File[] | undefined;

  if (!files?.length) {
    return res.status(400).json({
      error: "Select at least one milestone photo."
    });
  }

  const { issuedAt, signature } = req.body ?? {};

  if (
    typeof issuedAt !== "string" ||
    typeof signature !== "string"
  ) {
    return res.status(400).json({
      error: "Wallet authorization is required."
    });
  }

  try {
    const result = await uploadMilestonePhotos(
      campaignId,
      Number(milestoneValue),
      files.map((file) => ({
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size
      })),
      issuedAt,
      signature
    );

    return res.status(201).json({
      message: "Milestone photos uploaded successfully.",
      data: result
    });
  } catch (error) {
    return errorResponse(error, res);
  }
}
