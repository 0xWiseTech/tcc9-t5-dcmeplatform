import { config } from "dotenv";
import { resolve, basename } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { isAddress, verifyMessage } from "ethers";

import { prisma } from "../../database/prisma.js";
import { contractAddress, escrowContract } from "../../blockchain/escrow.js";

// Load local storage credentials without overriding Render environment variables.
config({
  path: resolve(process.cwd(), ".env.storage"),
  override: false
});

const chainId = BigInt(process.env.CHAIN_ID ?? "11155111");
const bucket = process.env.NEON_STORAGE_BUCKET ?? "fundbridge-media";

type UploadAction = "campaign-cover" | "milestone-photos";

type ImageFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

type PreparedImage = {
  buffer: Buffer;
  hash: string;
  originalSize: number;
  originalMime: string;
  fileName: string;
  storedSize: number;
  storedMime: "image/webp";
};

let s3Client: S3Client | null = null;

function getStorageClient(): S3Client {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  if (!endpoint || !region || !accessKeyId || !secretAccessKey) {
    throw new Error("Neon Object Storage is not configured on the backend.");
  }

  if (!s3Client) {
    s3Client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId,
        secretAccessKey
      }
    });
  }

  return s3Client;
}

function getPublicUrl(objectKey: string): string {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;

  if (!endpoint) {
    throw new Error("Neon Object Storage endpoint is missing.");
  }

  const encodedKey = objectKey
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  return `${endpoint.replace(/\/+$/, "")}/${bucket}/${encodedKey}`;
}

function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function sanitizeFileName(name: string): string {
  return basename(name)
    .replace(/[^\w.-]/g, "_")
    .slice(0, 160) || "image";
}

async function prepareImage(file: ImageFile): Promise<PreparedImage> {
  if (!file.buffer?.length) {
    throw new Error("An uploaded image is empty.");
  }

  const originalMime = file.mimetype.toLowerCase();

  if (!["image/jpeg", "image/png", "image/webp"].includes(originalMime)) {
    throw new Error("Only JPEG, PNG and WebP images are accepted.");
  }

  const hash = sha256(file.buffer);

  const image = sharp(file.buffer, {
    limitInputPixels: 25_000_000
  });

  const metadata = await image.metadata();

  if (
    !metadata.width ||
    !metadata.height ||
    !["jpeg", "png", "webp"].includes(metadata.format ?? "")
  ) {
    throw new Error("The uploaded file is not a valid supported image.");
  }

  const result = await image
    .rotate()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true
    })
    .webp({ quality: 82 })
    .toBuffer();

  return {
    buffer: result,
    hash,
    originalSize: file.size,
    originalMime,
    fileName: sanitizeFileName(file.originalname),
    storedSize: result.length,
    storedMime: "image/webp"
  };
}

function buildAuthorizationMessage(
  action: UploadAction,
  campaignId: string,
  milestoneIndex: number | null,
  images: PreparedImage[],
  issuedAt: number
): string {
  const manifest = images
    .map((image) =>
      `${image.hash}:${image.originalSize}:${image.originalMime}`
    )
    .join(",");

  return [
    "FundBridge media upload authorization",
    `Action: ${action}`,
    `Chain ID: ${chainId.toString()}`,
    `Contract: ${contractAddress.toLowerCase()}`,
    `Campaign ID: ${campaignId}`,
    `Milestone Index: ${milestoneIndex === null ? "none" : milestoneIndex}`,
    `Files: ${manifest}`,
    `Issued At: ${issuedAt}`
  ].join("\n");
}

async function verifyCreatorAuthorization(
  action: UploadAction,
  campaignId: string,
  milestoneIndex: number | null,
  images: PreparedImage[],
  issuedAtValue: string,
  signature: string
): Promise<string> {
  const issuedAt = Number(issuedAtValue);

  if (
    !Number.isSafeInteger(issuedAt) ||
    Math.abs(Math.floor(Date.now() / 1000) - issuedAt) > 300
  ) {
    throw new Error("Upload authorization expired. Please sign again.");
  }

  if (!signature || !/^0x[0-9a-fA-F]+$/.test(signature)) {
    throw new Error("A valid wallet signature is required.");
  }

  const message = buildAuthorizationMessage(
    action,
    campaignId,
    milestoneIndex,
    images,
    issuedAt
  );

  let signerAddress: string;

  try {
    signerAddress = verifyMessage(message, signature);
  } catch {
    throw new Error("The wallet signature could not be verified.");
  }

  if (!isAddress(signerAddress)) {
    throw new Error("The signing wallet address is invalid.");
  }

  const onChainCampaign = await escrowContract
    .getFunction("campaigns")
    .staticCall(BigInt(campaignId));

  if (!onChainCampaign.exists) {
    throw new Error("Campaign does not exist on Sepolia.");
  }

  if (
    String(onChainCampaign.creator).toLowerCase() !==
    signerAddress.toLowerCase()
  ) {
    throw new Error("Only the campaign creator can upload these images.");
  }

  return signerAddress.toLowerCase();
}

async function putImage(objectKey: string, image: PreparedImage) {
  await getStorageClient().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: image.buffer,
      ContentType: image.storedMime,
      CacheControl: "public, max-age=31536000, immutable"
    })
  );
}

async function deleteImage(objectKey: string): Promise<void> {
  try {
    await getStorageClient().send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: objectKey
      })
    );
  } catch (error) {
    console.error("Storage cleanup failed for an uploaded image:", error);
  }
}

export async function uploadCampaignCover(
  campaignId: string,
  file: ImageFile,
  issuedAt: string,
  signature: string
) {
  const image = await prepareImage(file);

  const creatorAddress = await verifyCreatorAuthorization(
    "campaign-cover",
    campaignId,
    null,
    [image],
    issuedAt,
    signature
  );

  const objectKey =
    `campaigns/${campaignId}/cover/${image.hash}.webp`;

  const oldRecord = await prisma.campaignCoverImage.findUnique({
    where: {
      chainId_contractAddress_onChainCampaignId: {
        chainId,
        contractAddress: contractAddress.toLowerCase(),
        onChainCampaignId: campaignId
      }
    }
  });

  await putImage(objectKey, image);

  try {
    const record = await prisma.campaignCoverImage.upsert({
      where: {
        chainId_contractAddress_onChainCampaignId: {
          chainId,
          contractAddress: contractAddress.toLowerCase(),
          onChainCampaignId: campaignId
        }
      },
      create: {
        chainId,
        contractAddress: contractAddress.toLowerCase(),
        onChainCampaignId: campaignId,
        creatorAddress,
        objectKey,
        reference: getPublicUrl(objectKey),
        contentHash: image.hash,
        fileName: image.fileName,
        mimeType: image.storedMime,
        sizeBytes: BigInt(image.storedSize)
      },
      update: {
        creatorAddress,
        objectKey,
        reference: getPublicUrl(objectKey),
        contentHash: image.hash,
        fileName: image.fileName,
        mimeType: image.storedMime,
        sizeBytes: BigInt(image.storedSize)
      }
    });

    if (oldRecord && oldRecord.objectKey !== objectKey) {
      await deleteImage(oldRecord.objectKey);
    }

    return {
      url: record.reference,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes.toString()
    };
  } catch (error) {
    if (!oldRecord || oldRecord.objectKey !== objectKey) {
      await deleteImage(objectKey);
    }
    throw error;
  }
}

export async function uploadMilestonePhotos(
  campaignId: string,
  milestoneIndex: number,
  files: ImageFile[],
  issuedAt: string,
  signature: string
) {
  if (!Number.isSafeInteger(milestoneIndex) || milestoneIndex < 0) {
    throw new Error("Invalid milestone index.");
  }

  if (files.length < 1 || files.length > 5) {
    throw new Error("Upload between 1 and 5 milestone photos.");
  }

  const images = await Promise.all(files.map(prepareImage));

  const creatorAddress = await verifyCreatorAuthorization(
    "milestone-photos",
    campaignId,
    milestoneIndex,
    images,
    issuedAt,
    signature
  );

  const [onChainCampaign, onChainMilestones] = await Promise.all([
    escrowContract.getFunction("campaigns").staticCall(BigInt(campaignId)),
    escrowContract.getFunction("getMilestones").staticCall(BigInt(campaignId))
  ]);

  if (Number(onChainCampaign.currentMilestone) !== milestoneIndex) {
    throw new Error("Photos can only be added to the current milestone.");
  }

  const onChainMilestone = onChainMilestones[milestoneIndex];

  if (
    !onChainMilestone ||
    Number(onChainMilestone.status) !== 1 ||
    !String(onChainMilestone.evidence).trim()
  ) {
    throw new Error(
      "Submit the milestone evidence transaction before uploading photos."
    );
  }

  const uploadedKeys: string[] = [];
  const results: Array<{
    id: string;
    url: string;
    fileName: string;
    mimeType: string;
    sizeBytes: string;
  }> = [];

  try {
    for (const image of images) {
      const objectKey =
        `campaigns/${campaignId}/milestones/${milestoneIndex}/${image.hash}.webp`;

      const existing = await prisma.campaignMilestonePhoto.findFirst({
        where: {
          chainId,
          contractAddress: contractAddress.toLowerCase(),
          onChainCampaignId: campaignId,
          milestoneIndex,
          contentHash: image.hash
        }
      });

      if (existing) {
        results.push({
          id: existing.id,
          url: existing.reference,
          fileName: existing.fileName,
          mimeType: existing.mimeType,
          sizeBytes: existing.sizeBytes.toString()
        });
        continue;
      }

      await putImage(objectKey, image);
      uploadedKeys.push(objectKey);

      const record = await prisma.campaignMilestonePhoto.create({
        data: {
          chainId,
          contractAddress: contractAddress.toLowerCase(),
          onChainCampaignId: campaignId,
          milestoneIndex,
          creatorAddress,
          objectKey,
          reference: getPublicUrl(objectKey),
          contentHash: image.hash,
          fileName: image.fileName,
          mimeType: image.storedMime,
          sizeBytes: BigInt(image.storedSize)
        }
      });

      results.push({
        id: record.id,
        url: record.reference,
        fileName: record.fileName,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes.toString()
      });
    }

    return {
      campaignId,
      milestoneIndex,
      data: results
    };
  } catch (error) {
    for (const objectKey of uploadedKeys) {
      await deleteImage(objectKey);
    }
    throw error;
  }
}
