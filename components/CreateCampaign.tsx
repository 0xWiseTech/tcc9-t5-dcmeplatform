"use client";

import { useState } from "react";
import { ethers } from "ethers";
import { connectWallet } from "@/lib/web3";
import { uploadFundBridgeImages } from "@/lib/mediaUpload";

const CONTRACT_ADDRESS = "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";

const CONTRACT_ABI = [
  "function createCampaign(string title,string description,uint256 fundingGoal,uint64 fundingDeadline,string[] milestoneDescriptions,uint16[] milestoneShares,uint64[] milestoneDeadlines) returns (uint256)",
  "event CampaignCreated(uint256 indexed campaignId,address indexed creator,uint256 fundingGoal,uint64 fundingDeadline)",
];

type ReceiptLog = {
  address: string;
  topics: readonly string[];
  data: string;
};

type Milestone = {
  description: string;
  share: string;
  deadline: string;
};

function dateAfterDays(days: number) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function CreateCampaign() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("0.02");
  const [fundingDeadline, setFundingDeadline] = useState(
    dateAfterDays(7)
  );

  const [milestones, setMilestones] = useState<Milestone[]>([
    {
      description: "",
      share: "50",
      deadline: dateAfterDays(14),
    },
    {
      description: "",
      share: "50",
      deadline: dateAfterDays(21),
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState("");
  const [success, setSuccess] = useState(false);
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [mediaNotice, setMediaNotice] = useState("");

  const updateMilestone = (
    index: number,
    field: keyof Milestone,
    value: string
  ) => {
    setMilestones((current) =>
      current.map((milestone, i) =>
        i === index ? { ...milestone, [field]: value } : milestone
      )
    );
  };

  const addMilestone = () => {
    if (milestones.length >= 10) return;

    setMilestones((current) => [
      ...current,
      {
        description: "",
        share: "",
        deadline: dateAfterDays((current.length + 2) * 7),
      },
    ]);
  };

  const removeMilestone = (index: number) => {
    if (milestones.length <= 1) return;

    setMilestones((current) =>
      current.filter((_, i) => i !== index)
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setTxHash("");
    setSuccess(false);
    setMediaNotice("");

    try {
      if (!title.trim() || !description.trim()) {
        throw new Error("Enter a campaign title and description.");
      }

      if (!goal || !Number.isFinite(Number(goal)) || Number(goal) <= 0) {
        throw new Error("Enter a valid funding goal in ETH.");
      }

      if (!fundingDeadline) {
        throw new Error("Select a funding deadline.");
      }

      const fundingTimestamp = Math.floor(
        new Date(fundingDeadline).getTime() / 1000
      );

      const now = Math.floor(Date.now() / 1000);

      if (!Number.isFinite(fundingTimestamp) || fundingTimestamp <= now) {
        throw new Error("The funding deadline must be in the future.");
      }

      if (milestones.length < 1 || milestones.length > 10) {
        throw new Error("A campaign must have between 1 and 10 milestones.");
      }

      const milestoneDescriptions = milestones.map((m) =>
        m.description.trim()
      );

      if (milestoneDescriptions.some((item) => !item)) {
        throw new Error("Enter a description for every milestone.");
      }

      const milestoneShares = milestones.map((m) => {
        if (!/^\d+(\.\d{1,2})?$/.test(m.share.trim())) {
          throw new Error("Milestone percentages must have at most 2 decimal places.");
        }

        const percentage = Number(m.share);

        if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
          throw new Error("Each milestone allocation must be above 0% and no more than 100%.");
        }

        return Math.round(percentage * 100);
      });

      const totalShares = milestoneShares.reduce(
        (total, share) => total + share,
        0
      );

      if (totalShares !== 10000) {
        throw new Error(
          `Milestone allocations must add up to exactly 100%. Current total: ${(totalShares / 100).toFixed(2)}%.`
        );
      }

      const milestoneDeadlines = milestones.map((m) => {
        if (!m.deadline) {
          throw new Error("Select a deadline for every milestone.");
        }

        const timestamp = Math.floor(new Date(m.deadline).getTime() / 1000);

        if (!Number.isFinite(timestamp)) {
          throw new Error("One of the milestone deadlines is invalid.");
        }

        return timestamp;
      });

      let previousDeadline = fundingTimestamp;

      for (const deadline of milestoneDeadlines) {
        if (deadline <= previousDeadline) {
          throw new Error(
            "Milestone deadlines must be later than the funding deadline and strictly increase in order."
          );
        }

        previousDeadline = deadline;
      }

      const fundingGoalWei = ethers.parseEther(goal);

      setLoading(true);

      const { signer } = await connectWallet();

      const contract = new ethers.Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
      );

      const transaction = await contract.createCampaign(
        title.trim(),
        description.trim(),
        fundingGoalWei,
        fundingTimestamp,
        milestoneDescriptions,
        milestoneShares,
        milestoneDeadlines
      );

      setTxHash(transaction.hash);

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("The transaction was not successfully confirmed.");
      }

      setSuccess(true);

      if (coverImage) {
        try {
          const createdEvent = receipt.logs
            .filter(
              (log: ReceiptLog) =>
                log.address.toLowerCase() === CONTRACT_ADDRESS.toLowerCase()
            )
            .map((log: ReceiptLog) => {
              try {
                return contract.interface.parseLog(log);
              } catch {
                return null;
              }
            })
            .find(
              (item: {
                name: string;
                args: { campaignId: { toString(): string } };
              } | null) => item?.name === "CampaignCreated"
            );

          const newCampaignId =
            createdEvent?.args.campaignId?.toString();

          if (!newCampaignId) {
            throw new Error("Could not identify the newly created campaign.");
          }

          await uploadFundBridgeImages({
            action: "campaign-cover",
            campaignId: newCampaignId,
            milestoneIndex: null,
            files: [coverImage],
            signer
          });

          setMediaNotice("Campaign cover image uploaded successfully.");
        } catch (uploadError) {
          setMediaNotice(
            `Campaign created successfully, but the cover image could not be uploaded: ${
              uploadError instanceof Error
                ? uploadError.message
                : "Unknown upload error."
            }`
          );
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Campaign creation failed.";

      setError(
        message.includes("user rejected")
          ? "You rejected the transaction in MetaMask."
          : message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
          Campaign Setup
        </p>
        <h2 className="mt-2 text-2xl font-bold text-slate-900">
          Create a Campaign
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Set your funding goal, deadline, and the milestones contributors
          will fund.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Campaign title
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Community Development Project"
            maxLength={100}
            required
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Campaign description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain the project, its purpose, and what the funds will achieve."
            rows={4}
            maxLength={2000}
            required
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Campaign cover image (optional)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={loading}
            onChange={(event) =>
              setCoverImage(event.target.files?.[0] ?? null)
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700"
          />
          <p className="mt-2 text-xs text-slate-500">
            JPEG, PNG or WebP. Maximum 5 MB. The image is uploaded after your
            campaign is successfully created.
          </p>
          {coverImage && (
            <p className="mt-2 text-sm text-slate-600">
              Selected: {coverImage.name}
            </p>
          )}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Funding goal (ETH)
            </label>
            <input
              type="number"
              min="0.000000000000000001"
              step="any"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Enter amount in ETH"
              required
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Funding deadline
            </label>
            <input
              type="datetime-local"
              value={fundingDeadline}
              onChange={(e) => setFundingDeadline(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Project milestones
              </h3>
              <p className="text-sm text-slate-500">
                Allocate the full funding goal across your milestones.
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700">
              {(
                milestones.reduce(
                  (total, m) => total + (Number(m.share) || 0),
                  0
                )
              ).toFixed(2)}% allocated
            </span>
          </div>

          <div className="space-y-5">
            {milestones.map((milestone, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h4 className="font-semibold text-slate-800">
                    Milestone {index + 1}
                  </h4>

                  {milestones.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMilestone(index)}
                      className="text-sm font-medium text-red-600 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Milestone description
                    </label>
                    <input
                      value={milestone.description}
                      onChange={(e) =>
                        updateMilestone(index, "description", e.target.value)
                      }
                      placeholder="What will be completed in this milestone?"
                      required
                      className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Funding allocation (%)
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        value={milestone.share}
                        onChange={(e) =>
                          updateMilestone(index, "share", e.target.value)
                        }
                        placeholder="50"
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Milestone deadline
                      </label>
                      <input
                        type="datetime-local"
                        value={milestone.deadline}
                        onChange={(e) =>
                          updateMilestone(index, "deadline", e.target.value)
                        }
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addMilestone}
            disabled={milestones.length >= 10}
            className="mt-4 rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            + Add milestone ({milestones.length}/10)
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <p className="font-semibold">Campaign created successfully.</p>
            <p className="mt-1">
              Your campaign has been successfully created on the Sepolia test network.
            </p>
            {mediaNotice && (
              <p className="mt-2 text-sm">{mediaNotice}</p>
            )}
          </div>
        )}

        {txHash && (
          <p className="break-all text-sm text-slate-600">
            Transaction:{" "}
            <a
              href={`https://sepolia.etherscan.io/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-blue-600 underline"
            >
              View on Sepolia Etherscan
            </a>
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Waiting for transaction..." : "Create Campaign"}
        </button>

        <p className="text-xs text-slate-500">
          This action requires a MetaMask transaction on Sepolia. Review the
          transaction details before confirming it.
        </p>
      </form>
    </section>
  );
}
