"use client";

import { useEffect, useState } from "react";

type Milestone = {
  id: number;
  description: string;
  shareBps: number;
  status: string;
  evidence: string | null;
};

type Campaign = {
  campaignId: string;
  creatorAddress: string;
  title: string;
  description: string;
  fundingGoalWei: string;
  totalRaisedWei: string;
  fundingDeadline: string;
  status: string;
  milestones: Milestone[];
};

type CampaignResponse = {
  data: Campaign[];
};

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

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

  const percentage = Number(
    (BigInt(raised) * 10000n) / target
  ) / 100;

  return Math.min(100, percentage);
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export default function CampaignOverview() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadCampaigns() {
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
          throw new Error(`Campaign API returned HTTP ${response.status}`);
        }

        const result = await response.json() as CampaignResponse;
        setCampaigns(Array.isArray(result.data) ? result.data : []);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load campaigns."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadCampaigns();

    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-slate-500">Loading campaigns from Sepolia...</p>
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
    <section className="mt-12 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
            Sepolia testnet
          </p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">
            Campaigns
          </h2>
          <p className="mt-2 text-slate-500">
            Campaign information synchronized from the blockchain.
          </p>
        </div>

        <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700">
          {campaigns.length} campaign{campaigns.length === 1 ? "" : "s"}
        </span>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-500">
          No campaigns have been indexed yet.
        </div>
      ) : (
        <div className="grid gap-6">
          {campaigns.map((campaign) => {
            const progress = getProgress(
              campaign.totalRaisedWei,
              campaign.fundingGoalWei
            );

            return (
              <article
                key={campaign.campaignId}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-500">
                    Campaign #{campaign.campaignId}
                  </span>

                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                    {campaign.status}
                  </span>
                </div>

                <h3 className="mt-4 text-2xl font-bold text-slate-900">
                  {campaign.title}
                </h3>

                <p className="mt-2 leading-relaxed text-slate-600">
                  {campaign.description}
                </p>

                <div className="mt-6 grid gap-5 sm:grid-cols-3">
                  <div>
                    <p className="text-sm text-slate-500">Amount raised</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {formatETH(campaign.totalRaisedWei)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">Funding goal</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {formatETH(campaign.fundingGoalWei)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">Creator</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {shortenAddress(campaign.creatorAddress)}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="mb-2 flex justify-between text-sm">
                    <span className="text-slate-500">Funding progress</span>
                    <span className="font-semibold text-slate-800">
                      {progress.toFixed(1)}%
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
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

                          <span className="text-sm font-semibold text-blue-700">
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
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
