"use client";

import { useEffect, useState } from "react";
import { BrowserProvider, Contract } from "ethers";
import { uploadFundBridgeImages } from "@/lib/mediaUpload";

const CONTRACT_ADDRESS =
  "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";

const SEPOLIA_CHAIN_ID = 11155111n;

const ABI = [
  "function finalizeFunding(uint256 campaignId)",
  "function submitMilestone(uint256 campaignId, string evidence)",
  "function finalizeMilestone(uint256 campaignId)",
  "function withdrawMilestoneFunds(uint256 campaignId, address payable recipient)",
  "function markMilestoneFailed(uint256 campaignId)"
];

type Milestone = {
  id: number;
  description: string;
  status: string;
  deadline: string | number;
  votingEndsAt: string | number;
};

type Campaign = {
  campaignId: string;
  creatorAddress: string;
  status: string;
  fundingDeadline: string | number;
  currentMilestone: number;
  milestones: Milestone[];
};

type Props = {
  campaign: Campaign;
  walletAddress: string;
  onSuccess: () => void;
};

type Action =
  | "finalizeFunding"
  | "submitMilestone"
  | "finalizeMilestone"
  | "withdrawFunds"
  | "markMilestoneFailed";

function toMilliseconds(value: string | number): number {
  const numeric = Number(value);

  if (Number.isFinite(numeric)) {
    return numeric < 1_000_000_000_000
      ? numeric * 1000
      : numeric;
  }

  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(value: string | number): string {
  const milliseconds = toMilliseconds(value);

  return milliseconds > 0
    ? new Date(milliseconds).toLocaleString()
    : "Unavailable";
}

export default function CreatorCampaignActions({
  campaign,
  walletAddress,
  onSuccess
}: Props) {
  const [evidence, setEvidence] = useState("");
  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);
  const [photoStatus, setPhotoStatus] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [pendingAction, setPendingAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const campaignStatus = campaign.status.toUpperCase();

  const currentMilestone = campaign.milestones.find(
    (milestone) => milestone.id === Number(campaign.currentMilestone)
  );

  const fundingDeadline = toMilliseconds(campaign.fundingDeadline);
  const milestoneDeadline = currentMilestone
    ? toMilliseconds(currentMilestone.deadline)
    : 0;
  const votingEndsAt = currentMilestone
    ? toMilliseconds(currentMilestone.votingEndsAt)
    : 0;

  const fundingEnded =
    fundingDeadline > 0 && now >= fundingDeadline;

  const milestoneDeadlinePassed =
    milestoneDeadline > 0 && now > milestoneDeadline;

  const votingEnded =
    votingEndsAt > 0 && now >= votingEndsAt;

  const isCreator =
    walletAddress.toLowerCase() === campaign.creatorAddress.toLowerCase();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  async function handleAction(action: Action) {
    setError("");
    setMessage("");

    if (
      action === "submitMilestone" &&
      !evidence.trim()
    ) {
      setError("Please provide milestone evidence before submitting.");
      return;
    }

    try {
      setPendingAction(action);

      if (!window.ethereum) {
        throw new Error("MetaMask is not available.");
      }

      const provider = new BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();

      if (network.chainId !== SEPOLIA_CHAIN_ID) {
        throw new Error("Please switch to the Sepolia test network.");
      }

      const signer = await provider.getSigner();
      const signerAddress = await signer.getAddress();

      if (signerAddress.toLowerCase() !== walletAddress.toLowerCase()) {
        throw new Error(
          "Your MetaMask account has changed. Reconnect your wallet."
        );
      }

      if (
        (action === "submitMilestone" || action === "withdrawFunds") &&
        signerAddress.toLowerCase() !== campaign.creatorAddress.toLowerCase()
      ) {
        throw new Error("Only the campaign creator can perform this action.");
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, signer);
      const campaignId = BigInt(campaign.campaignId);

      setMessage("Please confirm the transaction in MetaMask...");

      let transaction;

      switch (action) {
        case "finalizeFunding":
          transaction = await contract
            .getFunction("finalizeFunding")
            .send(campaignId);
          break;

        case "submitMilestone":
          transaction = await contract
            .getFunction("submitMilestone")
            .send(campaignId, evidence.trim());
          break;

        case "finalizeMilestone":
          transaction = await contract
            .getFunction("finalizeMilestone")
            .send(campaignId);
          break;

        case "withdrawFunds":
          transaction = await contract
            .getFunction("withdrawMilestoneFunds")
            .send(campaignId, walletAddress);
          break;

        case "markMilestoneFailed":
          transaction = await contract
            .getFunction("markMilestoneFailed")
            .send(campaignId);
          break;
      }

      setMessage("Transaction submitted. Waiting for confirmation...");

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("The transaction was not successful.");
      }

      const successMessages: Record<Action, string> = {
        finalizeFunding: "Funding has been finalized successfully.",
        submitMilestone: "Milestone evidence submitted successfully.",
        finalizeMilestone: "Milestone voting has been finalized.",
        withdrawFunds: "Approved milestone funds withdrawn successfully.",
        markMilestoneFailed: "The overdue milestone has been marked as failed."
      };

      setMessage(successMessages[action]);

      if (action === "submitMilestone") {
        setEvidence("");

        if (selectedPhotos.length > 0 && currentMilestone) {
          try {
            setPhotoError("");
            setPhotoStatus("Uploading milestone photos...");

            await uploadFundBridgeImages({
              action: "milestone-photos",
              campaignId: campaign.campaignId,
              milestoneIndex: currentMilestone.id,
              files: selectedPhotos,
              signer
            });

            setSelectedPhotos([]);
            setPhotoStatus("Milestone photos uploaded successfully.");
          } catch (uploadError) {
            setPhotoStatus(
              "The milestone was submitted successfully. The photos still need uploading."
            );
            setPhotoError(
              uploadError instanceof Error
                ? uploadError.message
                : "Photo upload failed."
            );
          }
        }
      }

      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The transaction could not be completed."
      );
      setMessage("");
    } finally {
      setPendingAction(null);
    }
  }

  async function retryPhotoUpload() {
    if (!currentMilestone || selectedPhotos.length === 0) return;

    try {
      setPhotoError("");
      setPhotoStatus("Connecting wallet...");

      if (!window.ethereum) {
        throw new Error("MetaMask is not available.");
      }

      const provider = new BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();

      if (network.chainId !== SEPOLIA_CHAIN_ID) {
        throw new Error("Please switch to the Sepolia test network.");
      }

      const signer = await provider.getSigner();
      const signerAddress = await signer.getAddress();

      if (signerAddress.toLowerCase() !== campaign.creatorAddress.toLowerCase()) {
        throw new Error("Only the campaign creator can upload these photos.");
      }

      setPhotoStatus("Uploading milestone photos...");

      await uploadFundBridgeImages({
        action: "milestone-photos",
        campaignId: campaign.campaignId,
        milestoneIndex: currentMilestone.id,
        files: selectedPhotos,
        signer
      });

      setSelectedPhotos([]);
      setPhotoStatus("Milestone photos uploaded successfully.");
      setPhotoError("");
      onSuccess();
    } catch (uploadError) {
      setPhotoStatus("");
      setPhotoError(
        uploadError instanceof Error
          ? uploadError.message
          : "Photo upload failed."
      );
    }
  }

  if (!isCreator) {
    return null;
  }

  return (
    <section className="mt-6 border-t border-slate-100 pt-5">
      <h4 className="font-semibold text-slate-900">
        Campaign management
      </h4>

      <div className="mt-4 space-y-4">
        {campaignStatus === "FUNDING" && (
          <div className="rounded-xl bg-slate-50 p-4">
            <h5 className="font-semibold text-slate-900">
              Finalize campaign funding
            </h5>

            <p className="mt-2 text-sm text-slate-600">
              Funding deadline: {formatDate(campaign.fundingDeadline)}
            </p>

            <p className="mt-2 text-sm text-slate-600">
              Anyone can finalize funding after the deadline. The contract
              will activate the campaign if its funding goal was reached;
              otherwise, it will mark the campaign as failed.
            </p>

            <button
              onClick={() => handleAction("finalizeFunding")}
              disabled={!fundingEnded || pendingAction !== null}
              className="mt-4 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pendingAction === "finalizeFunding"
                ? "Processing..."
                : "Finalize funding"}
            </button>

            {!fundingEnded && (
              <p className="mt-2 text-sm text-slate-500">
                This action becomes available when the funding deadline passes.
              </p>
            )}
          </div>
        )}

        {campaignStatus === "ACTIVE" && !currentMilestone && (
          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            Current milestone information is not available.
          </p>
        )}

        {campaignStatus === "ACTIVE" &&
          currentMilestone?.status.toUpperCase() === "PENDING" && (
            <div className="rounded-xl bg-slate-50 p-4">
              <h5 className="font-semibold text-slate-900">
                Milestone {currentMilestone.id + 1}: Submit evidence
              </h5>

              <p className="mt-2 text-sm text-slate-600">
                {currentMilestone.description}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Milestone deadline: {formatDate(currentMilestone.deadline)}
              </p>

              {milestoneDeadlinePassed ? (
                <>
                  <p className="mt-3 text-sm text-red-700">
                    The milestone deadline has passed without a submission.
                    Anyone can now mark this milestone as failed.
                  </p>

                  <button
                    onClick={() => handleAction("markMilestoneFailed")}
                    disabled={pendingAction !== null}
                    className="mt-4 rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {pendingAction === "markMilestoneFailed"
                      ? "Processing..."
                      : "Mark milestone as failed"}
                  </button>
                </>
              ) : (
                <>
                  <textarea
                    value={evidence}
                    onChange={(event) => setEvidence(event.target.value)}
                    placeholder="Add a link or description showing that this milestone has been completed."
                    rows={4}
                    disabled={pendingAction !== null}
                    className="mt-4 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />

                  <div className="mt-4">
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Milestone photos (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={pendingAction !== null}
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        if (files.length > 5) {
                          setPhotoError("Select no more than five photos.");
                          setSelectedPhotos(files.slice(0, 5));
                        } else {
                          setPhotoError("");
                          setSelectedPhotos(files);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-700"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Select up to five JPEG, PNG or WebP images, maximum 5 MB each.
                      They upload after the milestone transaction is confirmed.
                    </p>
                    {selectedPhotos.length > 0 && (
                      <p className="mt-2 text-sm text-slate-600">
                        {selectedPhotos.length} photo(s) selected
                      </p>
                    )}
                    {photoError && (
                      <p className="mt-2 text-sm text-red-600">{photoError}</p>
                    )}
                    {photoStatus && (
                      <p className="mt-2 text-sm text-slate-600">{photoStatus}</p>
                    )}
                  </div>

                  <button
                    onClick={() => handleAction("submitMilestone")}
                    disabled={
                      !evidence.trim() ||
                      milestoneDeadline === 0 ||
                      pendingAction !== null
                    }
                    className="mt-3 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {pendingAction === "submitMilestone"
                      ? "Processing..."
                      : "Submit milestone evidence"}
                  </button>
                </>
              )}
            </div>
          )}

        {campaignStatus === "ACTIVE" &&
          currentMilestone?.status.toUpperCase() === "SUBMITTED" && (
            <div className="rounded-xl bg-slate-50 p-4">
              <h5 className="font-semibold text-slate-900">
                Finalize milestone voting
              </h5>

              <p className="mt-2 text-sm text-slate-600">
                Milestone {currentMilestone.id + 1}:{" "}
                {currentMilestone.description}
              </p>

              <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Add or retry milestone photos (optional)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={pendingAction !== null}
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []);
                    setPhotoError(
                      files.length > 5 ? "Select no more than five photos." : ""
                    );
                    setSelectedPhotos(files.slice(0, 5));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-700"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Up to five JPEG, PNG or WebP images, maximum 5 MB each.
                </p>
                {selectedPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={retryPhotoUpload}
                    disabled={pendingAction !== null}
                    className="mt-3 rounded-lg bg-[#d94f5b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#c43f4c] disabled:opacity-50"
                  >
                    Upload {selectedPhotos.length} photo(s)
                  </button>
                )}
                {photoError && (
                  <p className="mt-2 text-sm text-red-600">{photoError}</p>
                )}
                {photoStatus && (
                  <p className="mt-2 text-sm text-slate-600">{photoStatus}</p>
                )}
              </div>

              <p className="mt-3 text-sm text-slate-600">
                Voting ends: {formatDate(currentMilestone.votingEndsAt)}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Anyone can finalize the result after the seven-day voting period.
              </p>

              <button
                onClick={() => handleAction("finalizeMilestone")}
                disabled={!votingEnded || pendingAction !== null}
                className="mt-4 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pendingAction === "finalizeMilestone"
                  ? "Processing..."
                  : "Finalize milestone voting"}
              </button>

              {!votingEnded && (
                <p className="mt-2 text-sm text-slate-500">
                  This action becomes available when voting ends.
                </p>
              )}
            </div>
          )}

        {campaignStatus === "ACTIVE" &&
          currentMilestone?.status.toUpperCase() === "APPROVED" && (
            <div className="rounded-xl bg-green-50 p-4">
              <h5 className="font-semibold text-slate-900">
                Withdraw approved milestone funds
              </h5>

              <p className="mt-2 text-sm text-slate-600">
                Milestone {currentMilestone.id + 1} has been approved.
                You can release its allocated funds to your connected wallet.
              </p>

              <button
                onClick={() => handleAction("withdrawFunds")}
                disabled={pendingAction !== null}
                className="mt-4 rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pendingAction === "withdrawFunds"
                  ? "Processing..."
                  : "Withdraw approved funds"}
              </button>
            </div>
          )}

        {(campaignStatus === "FAILED" || campaignStatus === "COMPLETED") && (
          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            {campaignStatus === "FAILED"
              ? "This campaign has failed. Eligible contributors can claim their refunds."
              : "This campaign has completed all its milestones."}
          </p>
        )}
      </div>

      {message && (
        <p className="mt-3 break-words text-sm text-green-700">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-3 break-words text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
