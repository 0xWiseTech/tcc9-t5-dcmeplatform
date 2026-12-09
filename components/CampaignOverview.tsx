
"use client";

import Link from "next/link";
import CreatorCampaignActions from "./CreatorCampaignActions";
import CampaignActivity from "./CampaignActivity";
import { CampaignFailureDetails, RefundStamp, getRefundSummary as getOnChainRefundSummary } from "./CampaignFailureStatus";

import { useEffect, useState } from "react";
import { Contract, parseEther } from "ethers";
import { connectWallet } from "@/lib/web3";


type Milestone = {
  id: number;
  description: string;
  shareBps: number;
  status: string;
  evidence: string | null;
  deadline: string | number;
  votingEndsAt: string | number;
};

type Campaign = {
  campaignId: string;
  creatorAddress: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  fundingGoalWei: string;
  totalRaisedWei: string;
  totalReleasedWei: string;
  totalRefundClaimedWei: string;
  contributorCount: string;
  refundClaimCount: string;
  fundingDeadline: string;
  status: string;
  currentMilestone: number;
  milestones: Milestone[];
};

type CampaignResponse = {
  data: Campaign[];
};

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const CONTRACT_ADDRESS =
  "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";

const CONTRACT_ABI = [
  "function contribute(uint256 campaignId) external payable"
];

function formatETH(wei: string) {
  const value = BigInt(wei);
  const scale = 10n ** 18n;
  const whole = value / scale;

  const fraction = (value % scale)
    .toString()
    .padStart(18, "0")
    .slice(0, 4)
    .replace(/0+$/, "");

  return `${whole}${fraction ? `.${fraction}` : ""} ETH`;
}

function getProgress(raised: string, goal: string) {
  const target = BigInt(goal);

  if (target <= 0n) return 0;

  const percentage =
    Number((BigInt(raised) * 10000n) / target) / 100;

  return Math.min(100, percentage);
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function getCampaignFailureReason(campaign: Campaign): string {
  const rejectedMilestone = campaign.milestones.find(
    (milestone) => milestone.status.toUpperCase() === "REJECTED"
  );

  if (rejectedMilestone) {
    return (
      `Milestone ${rejectedMilestone.id + 1} did not meet the contract's ` +
      "contributor-voting requirements. The required quorum or approval " +
      "threshold was not achieved, so the campaign was marked as failed."
    );
  }

  const raised = BigInt(campaign.totalRaisedWei || "0");
  const goal = BigInt(campaign.fundingGoalWei || "0");

  if (raised < goal) {
    return (
      `The campaign raised ${formatETH(raised.toString())} against its ` +
      `${formatETH(goal.toString())} funding goal before the funding ` +
      "deadline. The target was not met, so the campaign was not activated."
    );
  }

  const currentMilestone = campaign.milestones.find(
    (milestone) => milestone.id === campaign.currentMilestone
  );

  if (
    currentMilestone &&
    currentMilestone.status.toUpperCase() === "PENDING"
  ) {
    return (
      `Milestone ${currentMilestone.id + 1} remained pending after its ` +
      "deadline. Evidence had not been submitted, so the smart contract " +
      "marked the campaign as failed."
    );
  }

  return (
    "The smart contract recorded this campaign as failed. " +
    "The specific failure trigger could not be identified from the " +
    "synchronized campaign data. Review the on-chain activity below."
  );
}

type RefundSummary = {
  label: string;
  detail: string;
  tone: "success" | "warning" | "neutral" | "danger";
};

function getRefundSummary(campaign: Campaign): RefundSummary {
  const contributors = BigInt(campaign.contributorCount || "0");
  const claims = BigInt(campaign.refundClaimCount || "0");

  const raised = BigInt(campaign.totalRaisedWei || "0");
  const released = BigInt(campaign.totalReleasedWei || "0");
  const refunded = BigInt(campaign.totalRefundClaimedWei || "0");

  const refundPool =
    raised > released ? raised - released : 0n;

  const outstanding =
    refundPool > refunded ? refundPool - refunded : 0n;

  if (contributors === 0n) {
    return {
      label: "NO REFUNDS DUE",
      tone: "neutral",
      detail:
        "No contributions were recorded, so there were no contributor refunds to claim."
    };
  }

  if (claims > contributors) {
    return {
      label: "VERIFY REFUNDS",
      tone: "danger",
      detail:
        "The indexed refund-claim count is higher than the contributor count. " +
        "Refund completion cannot be confirmed from these records."
    };
  }

  if (claims === contributors) {
    return {
      label: "REFUNDED",
      tone: "success",
      detail:
        `All ${contributors.toString()} contributor wallets have claimed ` +
        `their refunds. Total returned to contributors: ` +
        `${formatETH(refunded.toString())}.`
    };
  }

  return {
    label: "REFUND ONGOING",
    tone: "warning",
    detail:
      `Refund claims received from ${claims.toString()} of ` +
      `${contributors.toString()} contributors. ` +
      `${(contributors - claims).toString()} still need to claim. ` +
      `Returned so far: ${formatETH(refunded.toString())}. ` +
      `Remaining refundable balance: ${formatETH(outstanding.toString())}.`
  };
}

function ContributionForm({
  campaignId,
  onSuccess
}: {
  campaignId: string;
  onSuccess: (amountWei: bigint) => void;
}) {
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleContribution() {
    setError("");
    setMessage("");

    let amountWei: bigint;

    try {
      amountWei = parseEther(amount);

      if (amountWei <= 0n) {
        setError("Enter an amount greater than zero.");
        return;
      }
    } catch {
      setError("Enter a valid ETH amount.");
      return;
    }

    try {
      setSubmitting(true);

      // Uses the existing injected wallet or MetaMask Connect on mobile.
      const { signer } = await connectWallet();

      const contract = new Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
      );

      setMessage("Please confirm the transaction in MetaMask...");

      const transaction = await contract.contribute(
        campaignId,
        { value: amountWei }
      );

      setMessage("Transaction submitted. Waiting for confirmation...");

      await transaction.wait();

      onSuccess(amountWei);

      setAmount("");
      setMessage("Contribution successful!");
    } catch (err: any) {
      setError(
        err?.shortMessage ||
        err?.reason ||
        err?.message ||
        "Contribution failed."
      );
      setMessage("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-rose-100 bg-rose-50 p-5">
      <h4 className="font-semibold text-slate-900">
        Support this campaign
      </h4>

      <p className="mt-1 text-sm text-slate-600">
        Contribute ETH using your connected wallet.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <input
          type="number"
          min="0"
          step="any"
          placeholder="Amount in ETH"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={submitting}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
        />

        <button
          onClick={handleContribution}
          disabled={submitting || !amount}
          className="rounded-lg bg-[#d94f5b] px-5 py-3 font-semibold text-white hover:bg-[#c83f4c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Processing..." : "Contribute"}
        </button>
      </div>

      {message && (
        <p className="mt-3 text-sm text-green-700">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-3 break-words text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

type CampaignOverviewProps = {
  creatorAddress?: string;
};

export default function CampaignOverview({
  creatorAddress,
}: CampaignOverviewProps) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    let requestInFlight = false;
    let hasLoadedSuccessfully = false;

    async function loadCampaigns() {
      if (requestInFlight || controller.signal.aborted) return;
      requestInFlight = true;

      try {
        if (!API_URL) {
          throw new Error("Frontend API URL is not configured.");
        }

        const response = await fetch(
          `${API_URL.replace(/\/+$/, "")}/api/v1/campaigns`,
          {
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (!response.ok) {
          throw new Error(
            `Campaign API returned HTTP ${response.status}`
          );
        }

        const result =
          (await response.json()) as CampaignResponse;

        const allCampaigns = Array.isArray(result.data)
          ? result.data
          : [];

        const visibleCampaigns = creatorAddress
          ? allCampaigns.filter(
              (campaign) =>
                campaign.creatorAddress.toLowerCase() ===
                creatorAddress.toLowerCase()
            )
          : allCampaigns;

        // Keep successful local contributions until the indexer catches up.
        setCampaigns((currentCampaigns) =>
          visibleCampaigns.map((incomingCampaign) => {
            const previousCampaign = currentCampaigns.find(
              (item) => item.campaignId === incomingCampaign.campaignId
            );

            if (!previousCampaign) return incomingCampaign;

            const previousRaised = BigInt(
              previousCampaign.totalRaisedWei || "0"
            );
            const serverRaised = BigInt(
              incomingCampaign.totalRaisedWei || "0"
            );

            return {
              ...incomingCampaign,
              totalRaisedWei:
                previousRaised > serverRaised
                  ? previousCampaign.totalRaisedWei
                  : incomingCampaign.totalRaisedWei
            };
          })
        );
        hasLoadedSuccessfully = true;
        setError("");
      } catch (err) {
        if (!controller.signal.aborted && !hasLoadedSuccessfully) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load campaigns."
          );
        }
      } finally {
        requestInFlight = false;

        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadCampaigns();

    const refreshInterval = window.setInterval(() => {
      void loadCampaigns();
    }, 20_000);

    return () => {
      window.clearInterval(refreshInterval);
      controller.abort();
    };
  }, [creatorAddress, refreshKey]);

  if (loading) {
    return (
      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-slate-500">
          Loading campaigns from Sepolia...
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="mt-10 rounded-2xl border border-red-200 bg-red-50 p-8">
        <h2 className="font-semibold text-red-800">
          Unable to load campaigns
        </h2>
        <p className="mt-2 text-sm text-red-700">{error}</p>
      </section>
    );
  }

  return (
    <section id="campaigns" className="mt-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-[#d94f5b]">
            Sepolia testnet
          </p>

          <h2 className="mt-2 text-3xl font-bold text-slate-900">
            Campaigns
          </h2>

          <p className="mt-2 text-slate-500">
            Campaign information synchronized from the blockchain.
          </p>
        </div>

        <span className="rounded-full bg-rose-50 px-4 py-2 text-sm font-medium text-[#d94f5b]">
          {campaigns.length} campaign
          {campaigns.length === 1 ? "" : "s"}
        </span>
      </div>

      {campaigns.length === 0 ? (
        creatorAddress ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <p className="text-sm font-semibold text-slate-500">
              You haven't created a campaign yet.
            </p>

            <h3 className="mt-3 text-xl font-semibold text-slate-900">
              Ready to bring an idea to life?
            </h3>

            <p className="mt-2 text-slate-600">
              Launch your first campaign and give people an opportunity
              to support what you're building.
            </p>

            <Link
              href="/create-campaign"
              className="fb-button fb-button-primary mt-5 inline-flex"
            >
              Launch your first campaign
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-500">
            No campaigns have been indexed yet.
          </div>
        )
      ) : (
        <div className="grid gap-6">
          {campaigns.map((campaign) => {
            const progress = getProgress(
              campaign.totalRaisedWei,
              campaign.fundingGoalWei
            );

            const isFailed =
              campaign.status.toUpperCase() === "FAILED";

            const isCompleted =
              campaign.status.toUpperCase() === "COMPLETED";

            const refundSummary = isFailed
              ? getOnChainRefundSummary(campaign)
              : null;

            const normalStatusClass =
              campaign.status.toUpperCase() === "ACTIVE"
                ? "bg-green-50 text-green-700"
                : isCompleted
                  ? "bg-slate-100 text-slate-700"
                  : "bg-amber-50 text-amber-700";

            const failedStatusClass =
              refundSummary?.tone === "danger"
                ? "bg-red-50 text-red-700"
                : "bg-slate-100 text-slate-700";

            return (
              <article
                key={campaign.campaignId}
                className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                {campaign.coverImageUrl && (
                  <div className="mb-5 overflow-hidden rounded-xl border border-slate-100">
                    <img
                      src={campaign.coverImageUrl}
                      alt={`${campaign.title} campaign cover`}
                      loading="lazy"
                      className="h-52 w-full object-cover sm:h-64"
                    />
                  </div>
                )}

                <div className="flex items-start justify-between gap-4 sm:gap-6">
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-medium text-slate-500">
                      Campaign #{campaign.campaignId}
                    </span>

                    <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-[#d94f5b] sm:text-3xl">
                      {campaign.title}
                    </h3>

                    <p className="mt-2 leading-relaxed text-slate-600">
                      {campaign.description}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {isFailed &&
                    (refundSummary?.tone === "success" ||
                      refundSummary?.tone === "warning") ? (
                      <RefundStamp
                        label={refundSummary.label}
                        tone={
                          refundSummary.tone === "success"
                            ? "success"
                            : "warning"
                        }
                      />
                    ) : (
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          isFailed
                            ? failedStatusClass
                            : normalStatusClass
                        }`}
                      >
                        {isFailed
                          ? refundSummary?.label
                          : campaign.status}
                      </span>
                    )}
                  </div>
                </div>

                {isFailed && (
                  <CampaignFailureDetails campaign={campaign} />
                )}

                <div className="mt-6 grid gap-5 sm:grid-cols-3">
                  <div>
                    <p className="text-sm text-slate-500">
                      Amount raised
                    </p>

                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {formatETH(campaign.totalRaisedWei)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">
                      Funding goal
                    </p>

                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {formatETH(campaign.fundingGoalWei)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">
                      Creator
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {shortenAddress(campaign.creatorAddress)}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="mb-2 flex justify-between text-sm">
                    <span className="text-slate-500">
                      Funding progress
                    </span>

                    <span className="font-semibold text-slate-800">
                      {progress.toFixed(1)}%
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isFailed || isCompleted
                          ? "bg-slate-400"
                          : "bg-[#d94f5b]"
                      }`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <div className="mt-8 border-t border-slate-100 pt-6">
                  <h4 className="font-semibold text-slate-900">
                    Project milestones
                  </h4>

                  <div className="mt-4 space-y-3">
                    {campaign.milestones.map((milestone) => (
                      <div
                        key={milestone.id}
                        className="rounded-xl bg-slate-50 p-4"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium text-slate-800">
                            {milestone.id + 1}. {milestone.description}
                          </span>

                          <span className="text-sm font-semibold text-[#d94f5b]">
                            {milestone.status}
                          </span>
                        </div>

                        <p className="mt-1 text-sm text-slate-500">
                          {(milestone.shareBps / 100).toFixed(0)}% of campaign funds
                        </p>

                        {milestone.evidence && (
                          <p className="mt-3 text-sm leading-relaxed text-slate-600">
                            Evidence: {milestone.evidence}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <CampaignActivity
                  campaignId={campaign.campaignId}
                  campaignTitle={campaign.title}
                  refreshKey={refreshKey}
                />

                {creatorAddress && (
                  <CreatorCampaignActions
                    campaign={campaign}
                    walletAddress={creatorAddress}
                    onSuccess={() =>
                      setRefreshKey((current) => current + 1)
                    }
                  />
                )}

                {campaign.status.toUpperCase() === "FUNDING" && (
                  <ContributionForm
                    campaignId={campaign.campaignId}
                    onSuccess={(amountWei) => {
                      setCampaigns((current) =>
                        current.map((item) =>
                          item.campaignId === campaign.campaignId
                            ? {
                                ...item,
                                totalRaisedWei: (
                                  BigInt(item.totalRaisedWei) +
                                  amountWei
                                ).toString()
                              }
                            : item
                        )
                      );
                    }}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}