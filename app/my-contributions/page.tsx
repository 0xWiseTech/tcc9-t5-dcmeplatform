"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatEther } from "ethers";
import AppShell from "@/components/AppShell";
import { useWallet } from "@/context/WalletContext";
import ContributorCampaignActions from "@/components/ContributorCampaignActions";
import CampaignActivity from "@/components/CampaignActivity";
import { CampaignFailureDetails, RefundStamp, getRefundSummary } from "@/components/CampaignFailureStatus";

type WalletContribution = {
  campaignId: string;
  title: string;
  description: string;
  totalRaisedWei: string;
  fundingGoalWei: string;
  totalReleasedWei: string;
  totalRefundClaimedWei: string;
  contributorCount: string;
  refundClaimCount: string;
  status: string;
  currentMilestone: number;
  milestones: {
    id: number;
    description: string;
    evidence: string | null;
    status: string;
    votingEndsAt: string;
    votesForWei: string;
    votesAgainstWei: string;
  }[];
  contribution: {
    walletAddress: string;
    totalContributedWei: string;
    contributionCount: number;
    firstContributionAt: string;
    lastContributionAt: string;
  };
};

type ContributionsResponse = {
  data: WalletContribution[];
  pagination?: {
    page: number;
    total: number;
    totalPages: number;
  };
  error?: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

function formatETH(wei: string) {
  const value = formatEther(BigInt(wei));
  const [whole, fraction] = value.split(".");
  const trimmedFraction = fraction?.slice(0, 4).replace(/0+$/, "");

  return `${whole}${trimmedFraction ? `.${trimmedFraction}` : ""} ETH`;
}

export default function MyContributionsPage() {
  const {
    address,
    connected,
    connecting,
    connect,
    chainId,
    error: walletError,
  } = useWallet();

  const [contributions, setContributions] =
    useState<WalletContribution[]>([]);
  const [loading, setLoading] = useState(false);
  const [dataError, setDataError] = useState("");

  useEffect(() => {
    if (!connected || !address || chainId !== 11155111) {
      setContributions([]);
      setLoading(false);
      setDataError("");
      return;
    }

    const controller = new AbortController();

    async function loadContributions() {
      try {
        setLoading(true);
        setDataError("");

        if (!API_URL) {
          throw new Error("Frontend API URL is not configured.");
        }

        const response = await fetch(
          `${API_URL.replace(/\/+$/, "")}/api/v1/campaigns/wallet/${encodeURIComponent(address)}/contributions`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result =
          (await response.json()) as ContributionsResponse;

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to retrieve your contributions."
          );
        }

        setContributions(
          Array.isArray(result.data) ? result.data : []
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setDataError(
            err instanceof Error
              ? err.message
              : "Unable to load your contributions."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadContributions();

    return () => controller.abort();
  }, [connected, address, chainId]);

  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">YOUR ACTIVITY</span>
        <h1>My contributions</h1>
        <p>Track the campaigns you've supported.</p>
      </section>

      <section className="fb-data-panel">
        {!connected ? (
          <div className="fb-empty-state">
            <h2>Connect your wallet</h2>
            <p>
              Connect the wallet you used to contribute.
              Your contribution history will be associated
              with that address.
            </p>

            <button
              className="fb-button fb-button-primary"
              onClick={connect}
              disabled={connecting}
            >
              {connecting ? "Connecting..." : "Connect wallet"}
            </button>

            {walletError && (
              <p className="fb-error">{walletError}</p>
            )}
          </div>
        ) : chainId !== 11155111 ? (
          <div className="fb-empty-state">
            <h2>Wrong network</h2>
            <p className="fb-error">
              Please switch to the Sepolia test network.
            </p>
          </div>
        ) : loading ? (
          <div className="fb-empty-state">
            <p>Loading your contribution history...</p>
          </div>
        ) : dataError ? (
          <div className="fb-empty-state">
            <h2>Unable to load contributions</h2>
            <p className="fb-error">{dataError}</p>
          </div>
        ) : contributions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <p className="text-sm font-semibold text-slate-500">
              You haven't supported any campaign yet.
            </p>

            <h2 className="mt-3 text-xl font-semibold text-slate-900">
              Discover ideas worth supporting.
            </h2>

            <p className="mt-2 text-slate-600">
              Explore campaigns, find projects you believe in,
              and become part of their journey.
            </p>

            <Link
              href="/explore"
              className="fb-button fb-button-primary mt-5 inline-flex"
            >
              Explore campaigns
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Campaigns you've supported
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Your contribution history on Sepolia.
                </p>
              </div>

              <span className="rounded-full bg-rose-50 px-4 py-2 text-sm font-medium text-[#d94f5b]">
                {contributions.length} campaign
                {contributions.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid gap-8">
              {contributions.map((item) => {
                const isFailed =
                  item.status.toUpperCase() === "FAILED";

                const refundSummary = isFailed
                  ? getRefundSummary(item)
                  : null;

                const isCompleted =
                  item.status.toUpperCase() === "COMPLETED";

                const statusClass =
                  item.status.toUpperCase() === "ACTIVE"
                    ? "bg-green-50 text-green-700"
                    : isCompleted
                      ? "bg-slate-100 text-slate-700"
                      : item.status.toUpperCase() === "FUNDING"
                        ? "bg-amber-50 text-amber-700"
                        : refundSummary?.tone === "danger"
                          ? "bg-red-50 text-red-700"
                          : "bg-slate-100 text-slate-700";

                return (
                <article
                  key={item.campaignId}
                  className="relative overflow-hidden rounded-2xl border-2 border-[#efd2d5] border-l-[6px] border-l-[#d94f5b] bg-white p-5 shadow-[0_8px_24px_rgba(160,60,70,0.10)] transition-all duration-200 hover:border-[#dcaeb3] hover:shadow-[0_12px_30px_rgba(160,60,70,0.14)] sm:p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <span className="text-sm text-slate-500">
                        Campaign #{item.campaignId}
                      </span>

                      <h3 className="mt-3 text-xl font-extrabold tracking-tight text-[#d94f5b] sm:text-2xl">
                        {item.title}
                      </h3>

                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {item.description}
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
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}
                        >
                          {isFailed
                            ? refundSummary?.label
                            : item.status}
                        </span>
                      )}
                    </div>
                  </div>

                  {isFailed && (
                    <CampaignFailureDetails campaign={item} />
                  )}

                  <div className="mt-6 grid gap-5 sm:grid-cols-3">
                    <div>
                      <p className="text-sm text-slate-500">
                        Your total contribution
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {formatETH(item.contribution.totalContributedWei)}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-500">
                        Contribution transactions
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {item.contribution.contributionCount}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-500">
                        Last contribution
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {new Date(
                          item.contribution.lastContributionAt
                        ).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <ContributorCampaignActions
                    campaign={item}
                    walletAddress={address}
                  />

                  <CampaignActivity
                    campaignId={item.campaignId}
                    campaignTitle={item.title}
                    refreshKey={0}
                  />
                </article>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </AppShell>
  );
}
