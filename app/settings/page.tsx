"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { useWallet } from "@/context/WalletContext";

const CONTRACT_ADDRESS = "0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7";
const SEPOLIA_CHAIN_ID = 11155111;

export default function SettingsPage() {
  const {
    address,
    chainId,
    connected,
    connecting,
    error,
    connect,
    disconnect,
  } = useWallet();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("fundbridge-theme");
    setTheme(saved === "dark" ? "dark" : "light");
  }, []);

  function changeTheme() {
    const next = theme === "light" ? "dark" : "light";

    setTheme(next);

    window.dispatchEvent(
      new CustomEvent("fundbridge-theme-change", {
        detail: next,
      })
    );
  }

  async function copyContractAddress() {
    try {
      await navigator.clipboard.writeText(CONTRACT_ADDRESS);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const shortenedAddress = address
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : "";

  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">PREFERENCES</span>
        <h1>Settings</h1>
        <p>Manage your wallet, appearance and FundBridge information.</p>
      </section>

      <div className="fb-settings-container">

        {/* WALLET & ACCOUNT */}
        <section className="fb-settings-card">
          <div className="fb-settings-heading">
            <div>
              <span className="fb-settings-icon">◈</span>
              <h2>Wallet & Account</h2>
            </div>
            <span className="fb-settings-description">
              Manage your connected wallet.
            </span>
          </div>

          {connected ? (
            <>
              <div className="fb-settings-info-row">
                <span>Wallet address</span>
                <strong title={address}>{shortenedAddress}</strong>
              </div>

              <div className="fb-settings-info-row">
                <span>Network</span>
                <strong>
                  {chainId === SEPOLIA_CHAIN_ID
                    ? "Sepolia Testnet"
                    : `Unsupported network (${chainId})`}
                </strong>
              </div>

              <div className="fb-wallet-connected">
                <span className="fb-status-dot" />
                Wallet connected
              </div>

              <button
                className="fb-settings-danger-button"
                onClick={disconnect}
              >
                Disconnect wallet
              </button>

              <p className="fb-settings-note">
                This disconnects your wallet from FundBridge. It does not
                remove the site's connection permission from your wallet.
              </p>
            </>
          ) : (
            <>
              <div className="fb-wallet-disconnected">
                <span className="fb-status-dot offline" />
                No wallet connected
              </div>

              <p className="fb-settings-note">
                Connect your wallet to manage campaigns and contributions.
              </p>

              <button
                className="fb-settings-primary-button"
                onClick={connect}
                disabled={connecting}
              >
                {connecting ? "Connecting..." : "Connect wallet"}
              </button>

              {error && <p className="fb-settings-error">{error}</p>}
            </>
          )}
        </section>

        {/* APPEARANCE */}
        <section className="fb-settings-card">
          <div className="fb-settings-heading">
            <div>
              <span className="fb-settings-icon">☼</span>
              <h2>Appearance</h2>
            </div>
            <span className="fb-settings-description">
              Choose how FundBridge looks.
            </span>
          </div>

          <div className="fb-settings-info-row">
            <div>
              <strong>Dark mode</strong>
              <p>Switch between light and dark appearance.</p>
            </div>

            <button
              type="button"
              className={`fb-settings-switch ${theme === "dark" ? "on" : ""}`}
              onClick={changeTheme}
              aria-label="Toggle dark mode"
              aria-pressed={theme === "dark"}
            >
              <span />
            </button>
          </div>
        </section>

        {/* SECURITY & PRIVACY */}
        <section className="fb-settings-card">
          <div className="fb-settings-heading">
            <div>
              <span className="fb-settings-icon">⬡</span>
              <h2>Security & Privacy</h2>
            </div>
            <span className="fb-settings-description">
              Important information about using your wallet.
            </span>
          </div>

          <div className="fb-security-item">
            <strong>Transactions are approved by you</strong>
            <p>
              Review transaction details in your connected wallet before
              approving any blockchain transaction.
            </p>
          </div>

          <div className="fb-security-item">
            <strong>Protect your recovery phrase</strong>
            <p>
              Never share your wallet recovery phrase or private keys.
              FundBridge does not need them.
            </p>
          </div>

          <div className="fb-security-item">
            <strong>Check before signing</strong>
            <p>
              Make sure you are using the Sepolia test network and review
              transaction requests carefully.
            </p>
          </div>
        </section>

        {/* ABOUT & SUPPORT */}
        <section className="fb-settings-card">
          <div className="fb-settings-heading">
            <div>
              <span className="fb-settings-icon">ⓘ</span>
              <h2>About FundBridge</h2>
            </div>
            <span className="fb-settings-description">
              Application and smart contract information.
            </span>
          </div>

          <div className="fb-settings-info-row">
            <span>Application</span>
            <strong>FundBridge</strong>
          </div>

          <div className="fb-settings-info-row">
            <span>Network</span>
            <strong>Sepolia Testnet</strong>
          </div>

          <div className="fb-settings-info-row">
            <span>Chain ID</span>
            <strong>11155111</strong>
          </div>

          <div className="fb-contract-info">
            <span>Smart contract address</span>
            <code>{CONTRACT_ADDRESS}</code>

            <div className="fb-contract-actions">
              <button
                className="fb-settings-secondary-button"
                onClick={copyContractAddress}
              >
                {copied ? "Copied" : "Copy address"}
              </button>

              <a
                href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View on Etherscan ↗
              </a>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
