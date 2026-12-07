
"use client";

import { useState } from "react";
import { ethers } from "ethers";
import { connectWallet } from "@/lib/web3";

const CONTRACT_ADDRESS =
  "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";

const ABI = [
  "function contribute(uint256 campaignId) external payable"
];

type Props = {
  campaignId: string;
  onSuccess: (amountWei: string) => void;
};

export default function ContributionForm({
  campaignId,
  onSuccess
}: Props) {
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleContribute() {
    setError("");
    setMessage("");

    try {
      if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        throw new Error("Enter a valid ETH amount greater than zero.");
      }

      setLoading(true);
      setMessage("Connecting wallet...");

      const { signer } = await connectWallet();

      const contract = new ethers.Contract(
        CONTRACT_ADDRESS,
        ABI,
        signer
      );

      const value = ethers.parseEther(amount);

      setMessage("Please confirm the contribution in MetaMask...");

      const transaction = await contract
        .getFunction("contribute")
        .send(BigInt(campaignId), { value });

      setMessage("Transaction submitted. Waiting for confirmation...");

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("The contribution transaction failed.");
      }

      onSuccess(value.toString());
      setAmount("");
      setMessage(
        `Contribution successful! Transaction: ${transaction.hash}`
      );
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : "Contribution failed.";

      setError(
        errorMessage.includes("user rejected")
          ? "You rejected the transaction in MetaMask."
          : errorMessage
      );
      setMessage("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-5">
      <h4 className="font-semibold text-slate-900">
        Contribute to this campaign
      </h4>

      <p className="mt-1 text-sm text-slate-600">
        Support this project by contributing ETH on Sepolia.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <input
          type="number"
          min="0"
          step="0.001"
          placeholder="Amount in ETH"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={loading}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"
        />

        <button
          onClick={handleContribute}
          disabled={loading || !amount}
          className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Processing..." : "Contribute"}
        </button>
      </div>

      {message && (
        <p className="mt-3 break-all text-sm text-blue-700">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-3 break-words text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
