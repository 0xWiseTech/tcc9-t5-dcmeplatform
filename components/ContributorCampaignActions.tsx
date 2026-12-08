"use client";

import { useEffect, useState } from "react";
import { BrowserProvider, Contract, formatEther } from "ethers";

const CONTRACT_ADDRESS =
  "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";

const SEPOLIA_CHAIN_ID = 11155111n;
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type MilestonePhoto = {
  id: string;
  reference: string;
  fileName: string | null;
  mimeType: string | null;
  mediaType: string;
};

const ABI = [
  "function contributions(uint256,address) view returns (uint256)",
  "function hasVoted(uint256,uint256,address) view returns (bool)",
  "function hasClaimedRefund(uint256,address) view returns (bool)",
  "function voteOnMilestone(uint256,bool)",
  "function claimRefund(uint256)"
];

type Milestone = {
  id: number;
  description: string;
  evidence: string | null;
  status: string;
  votingEndsAt: string;
  votesForWei: string;
  votesAgainstWei: string;
};

type Campaign = {
  campaignId: string;
  status: string;
  currentMilestone: number;
  milestones: Milestone[];
};

type Props = {
  campaign: Campaign;
  walletAddress: string;
};

type Eligibility = {
  contributionWei: string;
  hasVoted: boolean;
  hasClaimedRefund: boolean;
};

function formatETH(wei: string) {
  const value = formatEther(BigInt(wei));
  const [whole, fraction] = value.split(".");
  const trimmed = fraction?.slice(0, 4).replace(/0+$/, "");

  return `${whole}${trimmed ? `.${trimmed}` : ""} ETH`;
}

async function getWalletContract(walletAddress: string) {
  if (typeof window === "undefined" || !window.ethereum) {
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

  return new Contract(CONTRACT_ADDRESS, ABI, signer);
}

export default function ContributorCampaignActions({
  campaign,
  walletAddress
}: Props) {
  const [eligibility, setEligibility] =
    useState<Eligibility | null>(null);

  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState("");
  const [pendingAction, setPendingAction] = useState<
    "approve" | "reject" | "refund" | null
  >(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [milestonePhotos, setMilestonePhotos] = useState<MilestonePhoto[]>([]);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photosError, setPhotosError] = useState("");

  const currentMilestone = campaign.milestones.find(
    (milestone) => milestone.id === campaign.currentMilestone
  );

  const campaignStatus = campaign.status.toUpperCase();

  const campaignFailed = campaignStatus === "FAILED";
  const campaignActive = campaignStatus === "ACTIVE";

  const milestoneSubmitted =
    campaignActive &&
    currentMilestone?.status.toUpperCase() === "SUBMITTED";

  const votingEndsAt = currentMilestone
    ? Number(currentMilestone.votingEndsAt) * 1000
    : 0;

  const votingOpen =
    milestoneSubmitted &&
    Number.isFinite(votingEndsAt) &&
    votingEndsAt > now;

  const isContributor =
    eligibility !== null &&
    BigInt(eligibility.contributionWei) > 0n;

  const canVote =
    !checking &&
    !checkError &&
    isContributor &&
    milestoneSubmitted &&
    votingOpen &&
    !eligibility?.hasVoted;

  const canClaimRefund =
    !checking &&
    !checkError &&
    isContributor &&
    campaignFailed &&
    !eligibility?.hasClaimedRefund;

  // Keep the voting button state accurate as the deadline approaches.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Verify contribution, voting history and refund history on Sepolia.
  useEffect(() => {
    let active = true;

    async function checkEligibility() {
      try {
        setChecking(true);
        setCheckError("");
        setEligibility(null);

        if (!window.ethereum) {
          throw new Error("MetaMask is not available.");
        }

        const provider = new BrowserProvider(window.ethereum);
        const network = await provider.getNetwork();

        if (network.chainId !== SEPOLIA_CHAIN_ID) {
          throw new Error("Please switch to Sepolia.");
        }

        const contract = new Contract(
          CONTRACT_ADDRESS,
          ABI,
          provider
        );

        const campaignId = BigInt(campaign.campaignId);
        const milestoneId = BigInt(
          currentMilestone?.id ?? campaign.currentMilestone
        );

        const [contribution, hasVoted, hasClaimedRefund] =
          await Promise.all([
            contract.getFunction("contributions").staticCall(
              campaignId,
              walletAddress
            ),
            contract.getFunction("hasVoted").staticCall(
              campaignId,
              milestoneId,
              walletAddress
            ),
            contract.getFunction("hasClaimedRefund").staticCall(
              campaignId,
              walletAddress
            )
          ]);

        if (active) {
          setEligibility({
            contributionWei: contribution.toString(),
            hasVoted,
            hasClaimedRefund
          });
        }
      } catch (err) {
        if (active) {
          setCheckError(
            err instanceof Error
              ? err.message
              : "Unable to verify your on-chain eligibility."
          );
        }
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    }

    void checkEligibility();

    return () => {
      active = false;
    };
  }, [
    campaign.campaignId,
    campaign.currentMilestone,
    campaign.status,
    currentMilestone?.id,
    walletAddress
  ]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMilestonePhotos() {
      if (!API_URL || !currentMilestone) {
        setMilestonePhotos([]);
        setPhotosLoading(false);
        return;
      }

      setPhotosLoading(true);
      setPhotosError("");

      try {
        const response = await fetch(
          `${API_URL.replace(/\/+$/, "")}/api/v1/campaigns/${campaign.campaignId}/milestones/${currentMilestone.id}/evidence`,
          { signal: controller.signal }
        );

        const payload = (await response.json()) as {
          data?: MilestonePhoto[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error || "Unable to load milestone photos.");
        }

        setMilestonePhotos(
          (payload.data ?? []).filter(
            (photo) =>
              photo.mediaType === "photo" &&
              photo.mimeType?.startsWith("image/")
          )
        );
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setPhotosError(
          err instanceof Error ? err.message : "Unable to load milestone photos."
        );
      } finally {
        if (!controller.signal.aborted) setPhotosLoading(false);
      }
    }

    void loadMilestonePhotos();
    return () => controller.abort();
  }, [campaign.campaignId, currentMilestone?.id]);

  function getVotingReason() {
    if (checking) return "Checking your contribution eligibility...";
    if (checkError) return "Eligibility could not be verified. Please try again.";
    if (!isContributor) return "Only verified campaign contributors can vote.";
    if (!campaignActive) return "Voting is only available while a campaign is active.";
    if (!currentMilestone) return "There is no current milestone available.";
    if (currentMilestone.status.toUpperCase() === "PENDING") {
      return "Voting opens when the creator submits milestone evidence.";
    }
    if (currentMilestone.status.toUpperCase() !== "SUBMITTED") {
      return "This milestone is no longer open for voting.";
    }
    if (eligibility?.hasVoted) return "You've already voted on this milestone.";
    if (!votingOpen) return "The voting period has ended.";
    return "Your wallet is eligible to vote.";
  }

  function getRefundReason() {
    if (checking) return "Checking your refund eligibility...";
    if (checkError) return "Eligibility could not be verified. Please try again.";
    if (!isContributor) return "Only verified campaign contributors can claim refunds.";
    if (!campaignFailed) return "Refunds become available if this campaign fails.";
    if (eligibility?.hasClaimedRefund) {
      return "Your refund has already been claimed.";
    }
    return "Your wallet is eligible to claim a refund.";
  }

  async function handleVote(approve: boolean) {
    try {
      setError("");
      setMessage("");
      setPendingAction(approve ? "approve" : "reject");

      const contract = await getWalletContract(walletAddress);
      const campaignId = BigInt(campaign.campaignId);
      const milestoneId = BigInt(
        currentMilestone?.id ?? campaign.currentMilestone
      );

      // Recheck eligibility immediately before submitting.
      const [contribution, alreadyVoted] = await Promise.all([
        contract.getFunction("contributions").staticCall(
          campaignId,
          walletAddress
        ),
        contract.getFunction("hasVoted").staticCall(
          campaignId,
          milestoneId,
          walletAddress
        )
      ]);

      if (contribution === 0n) {
        throw new Error("Only verified contributors can vote.");
      }

      if (alreadyVoted) {
        throw new Error("You have already voted on this milestone.");
      }

      if (!milestoneSubmitted || Date.now() >= votingEndsAt) {
        throw new Error("Voting is not currently open.");
      }

      setMessage("Please confirm your vote in MetaMask...");

      const transaction = await contract
        .getFunction("voteOnMilestone")
        .send(campaignId, approve);

      setMessage("Vote submitted. Waiting for confirmation...");

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("The voting transaction failed.");
      }

      setEligibility((current) =>
        current ? { ...current, hasVoted: true } : current
      );

      setMessage(
        `${approve ? "Approval" : "Rejection"} vote recorded successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit your vote."
      );
      setMessage("");
    } finally {
      setPendingAction(null);
    }
  }

  async function handleClaimRefund() {
    try {
      setError("");
      setMessage("");
      setPendingAction("refund");

      const contract = await getWalletContract(walletAddress);
      const campaignId = BigInt(campaign.campaignId);

      // Recheck refund eligibility immediately before submitting.
      const [contribution, alreadyClaimed] = await Promise.all([
        contract.getFunction("contributions").staticCall(
          campaignId,
          walletAddress
        ),
        contract.getFunction("hasClaimedRefund").staticCall(
          campaignId,
          walletAddress
        )
      ]);

      if (contribution === 0n) {
        throw new Error("Only contributors can claim refunds.");
      }

      if (!campaignFailed) {
        throw new Error("Refunds are only available for failed campaigns.");
      }

      if (alreadyClaimed) {
        throw new Error("Your refund has already been claimed.");
      }

      setMessage("Please confirm your refund claim in MetaMask...");

      const transaction = await contract
        .getFunction("claimRefund")
        .send(campaignId);

      setMessage("Refund submitted. Waiting for confirmation...");

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("The refund transaction failed.");
      }

      setEligibility((current) =>
        current
          ? { ...current, hasClaimedRefund: true }
          : current
      );

      setMessage("Your refund has been claimed successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to claim your refund."
      );
      setMessage("");
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <section className="mt-6 border-t border-slate-100 pt-5">
      <h4 className="font-semibold text-slate-900">
        Contributor actions
      </h4>

      <div className="mt-4 grid gap-4">
        {/* Voting is always visible. Eligibility determines whether it is clickable. */}
        <div className="rounded-xl bg-slate-50 p-4">
          <h5 className="font-semibold text-slate-900">
            Milestone voting
          </h5>

          {currentMilestone ? (
            <>
              <p className="mt-2 text-sm text-slate-700">
                Milestone {currentMilestone.id + 1}:{" "}
                {currentMilestone.description}
              </p>

              {currentMilestone.evidence && (
                <p className="mt-2 break-words text-sm text-slate-600">
                  Evidence: {currentMilestone.evidence}
                </p>
              )}

              {currentMilestone.status.toUpperCase() === "SUBMITTED" && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                  <h6 className="text-sm font-semibold text-slate-800">
                    Milestone evidence photos
                  </h6>

                  {photosLoading && (
                    <p className="mt-2 text-sm text-slate-500">
                      Loading photos...
                    </p>
                  )}

                  {photosError && (
                    <p className="mt-2 text-sm text-red-600">
                      {photosError}
                    </p>
                  )}

                  {milestonePhotos.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {milestonePhotos.map((photo) => (
                        <a
                          key={photo.id}
                          href={photo.reference}
                          target="_blank"
                          rel="noreferrer"
                          className="group overflow-hidden rounded-lg border border-slate-200"
                        >
                          <img
                            src={photo.reference}
                            alt={photo.fileName || "Milestone evidence photo"}
                            loading="lazy"
                            className="h-36 w-full object-cover transition-transform group-hover:scale-[1.03]"
                          />
                          {photo.fileName && (
                            <span className="block truncate px-2 py-1 text-xs text-slate-600">
                              {photo.fileName}
                            </span>
                          )}
                        </a>
                      ))}
                    </div>
                  )}

                  {!photosLoading && !photosError && milestonePhotos.length === 0 && (
                    <p className="mt-2 text-sm text-slate-500">
                      No additional photos were uploaded for this milestone.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Votes in favour</p>
                  <p className="font-semibold text-slate-900">
                    {formatETH(currentMilestone.votesForWei)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Votes against</p>
                  <p className="font-semibold text-slate-900">
                    {formatETH(currentMilestone.votesAgainstWei)}
                  </p>
                </div>
              </div>

              {votingEndsAt > 0 && Number.isFinite(votingEndsAt) && (
                <p className="mt-3 text-sm text-slate-500">
                  Voting closes: {new Date(votingEndsAt).toLocaleString()}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              No current milestone information is available.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={() => handleVote(true)}
              disabled={!canVote || pendingAction !== null}
              className="rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pendingAction === "approve"
                ? "Processing..."
                : "Approve milestone"}
            </button>

            <button
              onClick={() => handleVote(false)}
              disabled={!canVote || pendingAction !== null}
              className="rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pendingAction === "reject"
                ? "Processing..."
                : "Reject milestone"}
            </button>
          </div>

          <p className="mt-3 text-sm text-slate-600">
            {getVotingReason()}
          </p>
        </div>

        {/* Refund claiming is always visible. Eligibility determines whether it is clickable. */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h5 className="font-semibold text-slate-900">
            Campaign refund
          </h5>

          <p className="mt-2 text-sm text-slate-600">
            If a campaign fails, eligible contributors can claim their
            proportional share of the remaining refund pool.
          </p>

          <button
            onClick={handleClaimRefund}
            disabled={!canClaimRefund || pendingAction !== null}
            className="mt-4 rounded-lg bg-amber-600 px-5 py-3 font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pendingAction === "refund"
              ? "Processing..."
              : eligibility?.hasClaimedRefund
                ? "Refund already claimed"
                : "Claim my refund"}
          </button>

          <p className="mt-3 text-sm text-slate-600">
            {getRefundReason()}
          </p>
        </div>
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
