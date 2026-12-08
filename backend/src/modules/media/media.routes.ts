import { Router, type RequestHandler } from "express";
import multer from "multer";

import {
  uploadCampaignCoverHandler,
  uploadMilestonePhotosHandler
} from "./media.controller.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5,
    fields: 2,
    parts: 8
  },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowed.includes(file.mimetype.toLowerCase())) {
      return callback(
        new Error("Only JPEG, PNG and WebP images are accepted.")
      );
    }

    callback(null, true);
  }
});

function handleMultipart(parser: RequestHandler): RequestHandler {
  return (req, res, next) => {
    parser(req, res, (error?: unknown) => {
      if (!error) return next();

      if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

        return res.status(status).json({
          error:
            error.code === "LIMIT_FILE_SIZE"
              ? "Each image must be 5 MB or smaller."
              : error.message
        });
      }

      return res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "Invalid image upload."
      });
    });
  };
}

router.post(
  "/:id/cover-image",
  handleMultipart(upload.single("image")),
  uploadCampaignCoverHandler
);

router.post(
  "/:id/milestones/:milestoneId/photos",
  handleMultipart(upload.array("images", 5)),
  uploadMilestonePhotosHandler
);

export default router;
