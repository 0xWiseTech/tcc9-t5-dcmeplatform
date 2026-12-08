type UploadAction = "campaign-cover" | "milestone-photos";

type MessageSigner = {
  signMessage(message: string): Promise<string>;
};

type UploadOptions = {
  action: UploadAction;
  campaignId: string;
  milestoneIndex: number | null;
  files: File[];
  signer: MessageSigner;
};

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const CONTRACT_ADDRESS =
  "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";
const CHAIN_ID = "11155111";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

async function getFileHash(file: File): Promise<string> {
  const contents = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", contents);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function uploadFundBridgeImages({
  action,
  campaignId,
  milestoneIndex,
  files,
  signer
}: UploadOptions) {
  if (!API_URL) {
    throw new Error("Backend API URL is not configured.");
  }

  if (files.length < 1 || files.length > (action === "campaign-cover" ? 1 : 5)) {
    throw new Error("Invalid number of selected images.");
  }

  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type.toLowerCase())) {
      throw new Error("Only JPEG, PNG and WebP images are accepted.");
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      throw new Error("Each image must be larger than 0 and no more than 5 MB.");
    }
  }

  const manifest = await Promise.all(
    files.map(async (file) => {
      const hash = await getFileHash(file);
      return `${hash}:${file.size}:${file.type.toLowerCase()}`;
    })
  );

  const issuedAt = String(Math.floor(Date.now() / 1000));

  const message = [
    "FundBridge media upload authorization",
    `Action: ${action}`,
    `Chain ID: ${CHAIN_ID}`,
    `Contract: ${CONTRACT_ADDRESS.toLowerCase()}`,
    `Campaign ID: ${campaignId}`,
    `Milestone Index: ${milestoneIndex === null ? "none" : milestoneIndex}`,
    `Files: ${manifest.join(",")}`,
    `Issued At: ${issuedAt}`
  ].join("\n");

  const signature = await signer.signMessage(message);

  const formData = new FormData();

  if (action === "campaign-cover") {
    formData.append("image", files[0], files[0].name);
  } else {
    files.forEach((file) => formData.append("images", file, file.name));
  }

  formData.append("issuedAt", issuedAt);
  formData.append("signature", signature);

  const baseUrl = API_URL.replace(/\/+$/, "");
  const endpoint =
    action === "campaign-cover"
      ? `${baseUrl}/api/v1/media/${campaignId}/cover-image`
      : `${baseUrl}/api/v1/media/${campaignId}/milestones/${milestoneIndex}/photos`;

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      typeof result?.error === "string"
        ? result.error
        : "Image upload failed."
    );
  }

  return result?.data;
}
