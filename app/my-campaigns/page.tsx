"use client";

import AppShell from "@/components/AppShell";
import { useWallet } from "@/context/WalletContext";
import CampaignOverview from "@/components/CampaignOverview";

export default function MyCampaignsPage() {
  const {
    address,
    connected,
    connecting,
    connect,
    chainId,
    error,
  } = useWallet();

  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">CREATOR WORKSPACE</span>
        <h1>My campaigns</h1>
        <p>
          Manage your projects and monitor their funding progress.
        </p>
      </section>

      <section className="fb-data-panel">
        {!connected ? (
          <div className="fb-empty-state">
            <h2>Connect your wallet</h2>
            <p>
              Connect the wallet you used to create your campaigns
              to access your creator workspace.
            </p>

            <button
              className="fb-button fb-button-primary"
              onClick={connect}
              disabled={connecting}
            >
              {connecting ? "Connecting..." : "Connect wallet"}
            </button>

            {error && <p className="fb-error">{error}</p>}
          </div>
        ) : chainId !== 11155111 ? (
          <div className="fb-empty-state">
            <h2>Wrong network</h2>
            <p className="fb-error">
              Please switch your wallet to the Sepolia test network.
            </p>
          </div>
        ) : (
          <CampaignOverview creatorAddress={address} />
        )}
      </section>
    </AppShell>
  );
}
