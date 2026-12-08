"use client";

import { useEffect, useState } from "react";

type ActivityEvent = {
  eventName: string;
  transactionHash: string;
  logIndex: number;
  blockNumber: string;
  blockTimestamp: string;
  args: Record<string, unknown>;
};

type ActivityResponse = {
  data: ActivityEvent[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

function valueOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return "";
}

function formatETH(value: unknown): string {
  try {
    const amount = BigInt(valueOf(value));
    const scale = 10n ** 18n;
    const whole = amount / scale;

    const fraction = (amount % scale)
      .toString()
      .padStart(18, "0")
      .slice(0, 4)
      .replace(/0+$/, "");

    return `${whole}${fraction ? `.${fraction}` : ""} ETH`;
  } catch {
    return "Amount unavailable";
  }
}

function shortAddress(value: unknown): string {
  const address = valueOf(value);

  return address.length >= 10
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : "Unknown wallet";
}

function describeEvent(event: ActivityEvent): string {
  const args = event.args ?? {};

  const milestone =
    args.milestoneId === undefined
      ? null
      : Number(valueOf(args.milestoneId)) + 1;

  switch (event.eventName) {
    case "CampaignCreated":
      return "Campaign created on the blockchain.";

    case "ContributionReceived":
      return `${shortAddress(args.contributor)} contributed ${formatETH(args.amount)}.`;

    case "CampaignActivated":
      return "The funding goal was met and the campaign was activated.";

    case "CampaignFailed":
      return "The smart contract marked this campaign as failed.";

    case "MilestoneSubmitted":
      return `Evidence submitted for milestone ${milestone ?? ""}.`;

    case "VoteCast": {
      const approved =
        args.approved === true ||
        valueOf(args.approved).toLowerCase() === "true";

      return `${shortAddress(args.voter)} voted ${
        approved ? "in favour of" : "against"
      } milestone ${milestone ?? ""}.`;
    }

    case "MilestoneApproved":
      return `Milestone ${milestone ?? ""} was approved.`;

    case "MilestoneRejected":
      return `Milestone ${milestone ?? ""} did not meet the voting requirements.`;

    case "FundsReleased":
      return `${formatETH(args.amount)} released to ${shortAddress(args.recipient)}.`;

    case "RefundClaimed":
      return `${formatETH(args.amount)} refunded to ${shortAddress(args.contributor)}.`;

    case "CampaignCompleted":
      return "All campaign milestones were completed.";

    default:
      return event.eventName;
  }
}

export default function CampaignActivity({
  campaignId,
  campaignTitle,
  refreshKey
}: {
  campaignId: string;
  campaignTitle: string;
  refreshKey: number;
}) {
  const [latestEvent, setLatestEvent] =
    useState<ActivityEvent[]>([]);

  const [allEvents, setAllEvents] =
    useState<ActivityEvent[] | null>(null);

  const [totalEvents, setTotalEvents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingAll, setLoadingAll] = useState(false);
  const [error, setError] = useState("");
  const [allError, setAllError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  function getEndpoint(page: number, limit: number) {
    if (!API_URL) {
      throw new Error("Frontend API URL is not configured.");
    }

    return (
      `${API_URL.replace(/\/+$/, "")}` +
      `/api/v1/campaigns/${encodeURIComponent(campaignId)}/activity?page=${page}&limit=${limit}`
    );
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadLatestActivity() {
      try {
        setLoading(true);
        setError("");
        setExpanded(false);
        setAllEvents(null);
        setAllError("");
        setTotalEvents(0);

        const response = await fetch(getEndpoint(1, 1), {
          cache: "no-store",
          signal: controller.signal
        });

        if (!response.ok) {
          throw new Error(
            `Transaction history returned HTTP ${response.status}.`
          );
        }

        const result =
          (await response.json()) as ActivityResponse;

        if (!controller.signal.aborted) {
          setLatestEvent(
            Array.isArray(result.data) ? result.data.slice(0, 1) : []
          );

          setTotalEvents(
            result.pagination?.total ??
            result.data?.length ??
            0
          );
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load transaction history."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadLatestActivity();

    return () => controller.abort();
  }, [campaignId, refreshKey, retryKey]);

  async function toggleAllTransactions() {
    if (expanded) {
      setExpanded(false);
      return;
    }

    setExpanded(true);
    setAllError("");

    if (allEvents !== null) {
      return;
    }

    try {
      setLoadingAll(true);

      // Fetch the first page with the maximum allowed page size.
      const firstResponse = await fetch(getEndpoint(1, 100), {
        cache: "no-store"
      });

      if (!firstResponse.ok) {
        throw new Error(
          `Unable to load transaction history (HTTP ${firstResponse.status}).`
        );
      }

      const firstPage =
        (await firstResponse.json()) as ActivityResponse;

      const collected = Array.isArray(firstPage.data)
        ? [...firstPage.data]
        : [];

      const totalPages = firstPage.pagination?.totalPages ?? 1;

      // Fetch the remaining pages in small batches.
      for (let start = 2; start <= totalPages; start += 5) {
        const pageNumbers = Array.from(
          {
            length: Math.min(5, totalPages - start + 1)
          },
          (_, index) => start + index
        );

        const pages = await Promise.all(
          pageNumbers.map(async (page) => {
            const response = await fetch(getEndpoint(page, 100), {
              cache: "no-store"
            });

            if (!response.ok) {
              throw new Error(
                `Unable to load transaction history page ${page}.`
              );
            }

            return (await response.json()) as ActivityResponse;
          })
        );

        for (const page of pages) {
          if (Array.isArray(page.data)) {
            collected.push(...page.data);
          }
        }
      }

      // Keep transactions in newest-first order.
      collected.sort((a, b) => {
        const blockA = BigInt(a.blockNumber);
        const blockB = BigInt(b.blockNumber);

        if (blockA !== blockB) {
          return blockA > blockB ? -1 : 1;
        }

        return b.logIndex - a.logIndex;
      });

      setAllEvents(collected);
    } catch (err) {
      setAllError(
        err instanceof Error
          ? err.message
          : "Unable to load all transactions."
      );
    } finally {
      setLoadingAll(false);
    }
  }

  const visibleEvents =
    expanded && allEvents !== null
      ? allEvents
      : latestEvent;

  return (
    <div className="mt-8 border-t border-slate-100 pt-6">
      <h4 className="font-semibold text-slate-900">
        On-chain transaction history
      </h4>

      <p className="mt-1 text-sm text-slate-500">
        Recorded campaign activity on the Sepolia blockchain.
      </p>

      {loading && (
        <p className="mt-4 text-sm text-slate-500">
          Loading latest transaction...
        </p>
      )}

      {!loading && error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-800">
            Transaction history is temporarily unavailable.
          </p>

          <p className="mt-1 text-xs text-red-700">
            {error}
          </p>

          <button
            onClick={() => setRetryKey((current) => current + 1)}
            className="mt-3 text-sm font-semibold text-[#d94f5b] hover:underline"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && visibleEvents.length === 0 && (
        <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
          No indexed transactions are available yet.
        </p>
      )}

      {!loading && !error && visibleEvents.length > 0 && (
        <div className="mt-4 space-y-3">
          {visibleEvents.map((event) => (
            <div
              key={`${event.transactionHash}-${event.logIndex}`}
              className="rounded-xl border border-slate-100 bg-slate-50 p-4"
            >
              <p className="text-sm font-semibold text-slate-800">
                {describeEvent(event)}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {new Date(event.blockTimestamp).toLocaleString()}
                </span>

                <span className="text-xs text-slate-500">
                  Block {event.blockNumber}
                </span>
              </div>

              <a
                href={`https://sepolia.etherscan.io/tx/${event.transactionHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex text-xs font-semibold text-[#d94f5b] hover:text-[#bd3034]"
              >
                View transaction on Etherscan ↗
              </a>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && totalEvents > 1 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => void toggleAllTransactions()}
            disabled={loadingAll}
            aria-expanded={expanded}
            className="text-left text-sm font-semibold text-[#d94f5b] underline-offset-4 transition hover:underline disabled:cursor-wait disabled:opacity-60"
          >
            {loadingAll
              ? `Loading transactions for “${campaignTitle}”…`
              : expanded
                ? `Hide transactions for “${campaignTitle}” ↑`
                : `View all on-chain transactions for “${campaignTitle}” →`}
          </button>

          {expanded && loadingAll && (
            <p className="mt-2 text-xs text-slate-500">
              Loading complete campaign history...
            </p>
          )}

          {expanded && allError && (
            <div className="mt-2">
              <p className="text-xs text-red-700">
                {allError}
              </p>

              <button
                onClick={() => void toggleAllTransactions()}
                className="mt-1 text-xs font-semibold text-[#d94f5b] hover:underline"
              >
                Retry loading transactions
              </button>
            </div>
          )}

          {expanded && allEvents !== null && (
            <p className="mt-2 text-xs text-slate-400">
              Showing {allEvents.length} indexed transactions.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
