"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  connectWallet,
  disconnectWallet,
  getWalletProvider,
  type FundBridgeProvider,
} from "@/lib/web3";

type WalletContextType = {
  address: string;
  chainId: number | null;
  connected: boolean;
  connecting: boolean;
  error: string;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
};

const WalletContext = createContext<WalletContextType | undefined>(
  undefined
);

export function WalletProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [address, setAddress] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const syncWallet = useCallback(async (accounts?: unknown) => {
    try {
      const provider = await getWalletProvider();

      const accountList = Array.isArray(accounts)
        ? accounts
        : await provider.request({ method: "eth_accounts" });

      const accountsArray = accountList as string[];

      if (!accountsArray.length) {
        setAddress("");
        setChainId(null);
        return;
      }

      const currentChain = await provider.request({
        method: "eth_chainId",
      });

      setAddress(accountsArray[0]);
      setChainId(Number.parseInt(String(currentChain), 16));
      setError("");
    } catch {
      setAddress("");
      setChainId(null);
    }
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError("");

    try {
      await connectWallet();

      localStorage.removeItem("fundbridge-wallet-disconnected");

      await syncWallet();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wallet connection failed."
      );
    } finally {
      setConnecting(false);
    }
  }, [syncWallet]);

  const disconnect = useCallback(async () => {
    localStorage.setItem("fundbridge-wallet-disconnected", "true");
    setAddress("");
    setChainId(null);
    setError("");

    try {
      await disconnectWallet();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to end the wallet session."
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    let walletProvider: FundBridgeProvider | null = null;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];

      if (!accounts || !accounts.length) {
        setAddress("");
        setChainId(null);
        return;
      }

      void syncWallet(accounts);
    };

    const handleChainChanged = (...args: unknown[]) => {
      const chain = String(args[0]);
      setChainId(Number.parseInt(chain, 16));
    };

    async function initialize() {
      try {
        walletProvider = await getWalletProvider();

        if (!active) return;

        walletProvider.on?.("accountsChanged", handleAccountsChanged);
        walletProvider.on?.("chainChanged", handleChainChanged);

        const manuallyDisconnected = localStorage.getItem(
          "fundbridge-wallet-disconnected"
        );

        if (manuallyDisconnected !== "true") {
          await syncWallet();
        }
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setReady(true);
        }
      }
    }

    void initialize();

    return () => {
      active = false;

      walletProvider?.removeListener?.(
        "accountsChanged",
        handleAccountsChanged
      );

      walletProvider?.removeListener?.(
        "chainChanged",
        handleChainChanged
      );
    };
  }, [syncWallet]);

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        connected: Boolean(address),
        connecting,
        error: ready ? error : "",
        connect,
        disconnect,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error(
      "useWallet must be used inside WalletProvider."
    );
  }

  return context;
}
