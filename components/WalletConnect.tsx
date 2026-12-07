"use client";

import { useWallet } from "@/context/WalletContext";

export default function WalletConnect() {
  const {
    address,
    connected,
    connecting,
    error,
    connect,
    disconnect,
    chainId,
  } = useWallet();

  return (
    <div>
      {connected ? (
        <button
          onClick={disconnect}
          className="fb-button fb-button-primary"
          title="Disconnect wallet from FundBridge"
        >
          Disconnect ({address.slice(0, 6)}...)
        </button>
      ) : (
        <button
          onClick={connect}
          disabled={connecting}
          className="fb-button fb-button-primary disabled:opacity-50"
        >
          {connecting ? "Connecting..." : "Connect Wallet"}
        </button>
      )}

      {connected && chainId !== 11155111 && (
        <p className="mt-2 text-sm text-red-600">
          Please switch to Sepolia.
        </p>
      )}

      {error && (
        <p className="mt-2 text-sm text-red-600">{error}</p>
      )}
    </div>
  );
}
