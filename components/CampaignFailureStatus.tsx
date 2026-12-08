"use client";

import { useId } from "react";

export type FailedCampaignData = {
  totalRaisedWei: string;
  fundingGoalWei: string;
  totalReleasedWei: string;
  totalRefundClaimedWei: string;
  contributorCount: string;
  refundClaimCount: string;
  currentMilestone: number;
  milestones: {
    id: number;
    description: string;
    status: string;
  }[];
};

export type RefundSummary = {
  label: string;
  detail: string;
  tone: "success" | "warning" | "neutral" | "danger";
};

function formatETH(value: string): string {
  try {
    const amount = BigInt(value);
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

export function getRefundSummary(
  campaign: FailedCampaignData
): RefundSummary {
  const contributors = BigInt(campaign.contributorCount || "0");
  const claims = BigInt(campaign.refundClaimCount || "0");
  const raised = BigInt(campaign.totalRaisedWei || "0");
  const released = BigInt(campaign.totalReleasedWei || "0");
  const refunded = BigInt(campaign.totalRefundClaimedWei || "0");

  const refundPool = raised > released ? raised - released : 0n;
  const outstanding =
    refundPool > refunded ? refundPool - refunded : 0n;

  if (contributors === 0n) {
    return {
      label: "NO REFUNDS DUE",
      tone: "neutral",
      detail:
        "No contributions were recorded, so there are no contributor refunds to claim."
    };
  }

  if (claims > contributors) {
    return {
      label: "VERIFY REFUNDS",
      tone: "danger",
      detail:
        "The recorded refund-claim count exceeds the contributor count. " +
        "Refund completion needs verification."
    };
  }

  if (claims === contributors) {
    if (refunded >= refundPool) {
      return {
        label: "REFUNDED",
        tone: "success",
        detail:
          `All ${contributors.toString()} contributor wallets have claimed ` +
          `their refunds. Total returned: ${formatETH(refunded.toString())}.`
      };
    }

    return {
      label: "VERIFY REFUNDS",
      tone: "danger",
      detail:
        "All contributor wallets have recorded refund claims, but the " +
        "recorded refund amount does not match the refundable balance."
    };
  }

  return {
    label: "REFUND ONGOING",
    tone: "warning",
    detail:
      `${claims.toString()} of ${contributors.toString()} contributor ` +
      `wallets have claimed their refunds. ` +
      `${(contributors - claims).toString()} still need to claim. ` +
      `Returned so far: ${formatETH(refunded.toString())}. ` +
      `Remaining refundable balance: ${formatETH(outstanding.toString())}.`
  };
}

function getFailureReason(campaign: FailedCampaignData): string {
  const rejected = campaign.milestones.find(
    (item) => item.status.toUpperCase() === "REJECTED"
  );

  if (rejected) {
    return (
      `Milestone ${rejected.id + 1} did not meet the contributor-voting ` +
      "requirements. The required quorum or approval threshold was not " +
      "achieved, so the smart contract marked the campaign as failed."
    );
  }

  const raised = BigInt(campaign.totalRaisedWei || "0");
  const goal = BigInt(campaign.fundingGoalWei || "0");

  if (raised < goal) {
    return (
      `The campaign raised ${formatETH(campaign.totalRaisedWei)} against ` +
      `its ${formatETH(campaign.fundingGoalWei)} funding goal before the ` +
      "funding deadline. The target was not met, so the campaign was not activated."
    );
  }

  const current = campaign.milestones.find(
    (item) => item.id === campaign.currentMilestone
  );

  if (current?.status.toUpperCase() === "PENDING") {
    return (
      `Milestone ${current.id + 1} remained pending after its deadline. ` +
      "Evidence had not been submitted, so the smart contract marked " +
      "the campaign as failed."
    );
  }

  return (
    "The smart contract recorded this campaign as failed. " +
    "The specific failure trigger could not be identified from the " +
    "synchronized campaign data. Review the on-chain activity for details."
  );
}

export function RefundStamp({
  label,
  tone
}: {
  label: string;
  tone: "success" | "warning";
}) {
  const id = useId().replace(/:/g, "");
  const topArc = `${id}-top`;
  const bottomArc = `${id}-bottom`;

  // Green means refunds are complete. Amber means claims are ongoing.
  const ink = tone === "success" ? "#16834a" : "#a36a16";
  const isOngoing = tone === "warning";

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      role="img"
      aria-label={`FundBridge Transparent ${label}`}
      title={label}
    >
      <svg
        viewBox="0 0 220 220"
        className="h-32 w-32 -rotate-6 drop-shadow-sm sm:h-36 sm:w-36 lg:h-40 lg:w-40"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <path
            id={topArc}
            d="M 34 110 A 76 76 0 0 0 186 110"
          />
          <path
            id={bottomArc}
            d="M 34 110 A 76 76 0 0 1 186 110"
          />
        </defs>

        {/* Main double seal border */}
        <circle
          cx="110"
          cy="110"
          r="101"
          fill="none"
          stroke={ink}
          strokeWidth="5"
        />

        <circle
          cx="110"
          cy="110"
          r="93"
          fill="none"
          stroke={ink}
          strokeWidth="2.5"
        />

        {/* Decorative perforated ring */}
        <circle
          cx="110"
          cy="110"
          r="86"
          fill="none"
          stroke={ink}
          strokeWidth="2.5"
          strokeDasharray="2.5 4"
        />

        {/* Engraved radial details */}
        <g stroke={ink} strokeWidth="2" strokeLinecap="round">
          {Array.from({ length: 36 }, (_, index) => (
            <line
              key={index}
              x1="110"
              y1={index % 3 === 0 ? "8" : "12"}
              x2="110"
              y2="18"
              transform={`rotate(${index * 10} 110 110)`}
            />
          ))}
        </g>

        {/* Inner border and subtle centre fill */}
        <circle
          cx="110"
          cy="110"
          r="76"
          fill={tone === "success" ? "#f0fdf4" : "#fffbeb"}
          fillOpacity="0.85"
          stroke={ink}
          strokeWidth="3.5"
        />

        <circle
          cx="110"
          cy="110"
          r="67"
          fill="none"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />

        {/* Curved brand lettering */}
        <text
          fill={ink}
          fontSize="14"
          fontWeight="900"
          letterSpacing="2.2"
        >
          <textPath
            href={`#${topArc}`}
            startOffset="50%"
            textAnchor="middle"
          >
            FUNDBRIDGE
          </textPath>
        </text>

        <text
          fill={ink}
          fontSize="12"
          fontWeight="900"
          letterSpacing="2"
        >
          <textPath
            href={`#${bottomArc}`}
            startOffset="50%"
            textAnchor="middle"
          >
            TRANSPARENT
          </textPath>
        </text>

        {/* Central stamp inscription */}
        <path
          d="M 32 94 L 188 94 L 188 127 L 32 127 Z"
          fill={ink}
          fillOpacity="0.08"
          stroke={ink}
          strokeWidth="2"
        />

        {isOngoing ? (
          <>
            <text
              x="110"
              y="108"
              textAnchor="middle"
              fill={ink}
              fontSize="18"
              fontWeight="950"
              letterSpacing="0.8"
            >
              REFUND
            </text>

            <text
              x="110"
              y="124"
              textAnchor="middle"
              fill={ink}
              fontSize="12"
              fontWeight="900"
              letterSpacing="1.5"
            >
              ONGOING
            </text>
          </>
        ) : (
          <text
            x="110"
            y="115"
            textAnchor="middle"
            fill={ink}
            fontSize="20"
            fontWeight="950"
            letterSpacing="0.6"
            textLength="126"
            lengthAdjust="spacingAndGlyphs"
          >
            REFUNDED
          </text>
        )}

        {/* Decorative stars */}
        <g fill={ink} fontSize="13" textAnchor="middle">
          <text x="76" y="148">★</text>
          <text x="110" y="148">★</text>
          <text x="144" y="148">★</text>
        </g>
      </svg>
    </div>
  );
}



export function CampaignFailureDetails({
  campaign
}: {
  campaign: FailedCampaignData;
}) {
  const refund = getRefundSummary(campaign);
  const reason = getFailureReason(campaign);
  const released = BigInt(campaign.totalReleasedWei || "0");

  const refundStyle =
    refund.tone === "success"
      ? "border-green-200 bg-green-50"
      : refund.tone === "warning"
        ? "border-amber-200 bg-amber-50"
        : refund.tone === "danger"
          ? "border-red-200 bg-red-50"
          : "border-slate-200 bg-slate-50";

  const refundText =
    refund.tone === "success"
      ? "text-green-700"
      : refund.tone === "warning"
        ? "text-amber-700"
        : refund.tone === "danger"
          ? "text-red-700"
          : "text-slate-700";

  return (
    <div className="mt-4 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-3">

      {/* Always-visible refund information */}
      <div
        className={`flex min-w-0 min-h-[112px] flex-col justify-center rounded-xl border p-4 sm:col-start-1 ${refundStyle}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Refund progress
          </span>

          <span className={`text-xs font-extrabold ${refundText}`}>
            {refund.label}
          </span>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {refund.detail}
        </p>

        {released > 0n && (
          <p className="mt-2 border-t border-slate-200/70 pt-2 text-xs leading-relaxed text-slate-500">
            {formatETH(campaign.totalReleasedWei)} was released for
            previously approved milestones and is excluded from
            contributor refunds.
          </p>
        )}
      </div>

      {/* Same-width failure explanation card */}
      <details className="group relative min-w-0 justify-self-end sm:col-start-3 sm:w-fit sm:max-w-[270px]">
        <summary className="flex min-h-[68px] w-full cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-rose-200 bg-white p-3 transition hover:bg-rose-50 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 font-bold text-[#d94f5b]">
              ?
            </span>

            <span className="min-w-0">
              <span className="block text-sm font-bold text-slate-800">
                Why did this campaign fail?
              </span>

              <span className="mt-1 block text-xs text-[#d94f5b]">
                View explanation
              </span>
            </span>
          </span>

          <svg
            viewBox="0 0 20 20"
            fill="none"
            className="h-4 w-4 shrink-0 text-[#d94f5b] transition-transform group-open:rotate-180"
            aria-hidden="true"
          >
            <path
              d="m5 7.5 5 5 5-5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </summary>

        <div className="absolute right-0 top-full z-40 mt-2 w-[min(420px,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
          <h5 className="text-sm font-bold text-slate-900">
            Campaign failure explanation
          </h5>

          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {reason}
          </p>

          <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
            This outcome was recorded by the smart contract.
            The transaction history provides the corresponding
            on-chain records.
          </p>
        </div>
      </details>
    </div>
  );
}
