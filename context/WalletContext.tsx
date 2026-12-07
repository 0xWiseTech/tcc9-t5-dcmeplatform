"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { BrowserProvider } from "ethers";
import { connectWallet } from "@/lib/web3";

type WalletContextType = {
  address: string;
  chainId: number | null;
  connected: boolean;
  connecting: boolean;
  error: string;
  connect: () => Promise<void>;
  disconnect: () => void;
};

type EthereumProvider = {
  request: (args: {
    method: string;
    params?: unknown[];
  }) => Promise<unknown>;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void
  ) => void;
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

  const getEthereum = useCallback(() => {
    return (
      window as Window & { ethereum?: EthereumProvider }
    ).ethereum;
  }, []);

  const syncWallet = useCallback(
    async (accounts?: unknown) => {
      const ethereum = getEthereum();

      if (!ethereum) {
        setAddress("");
        setChainId(null);
        return;
      }

      try {
        const accountList = Array.isArray(accounts)
          ? accounts
          : await ethereum.request({ method: "eth_accounts" });

        const accountsArray = accountList as string[];

        if (!accountsArray.length) {
          setAddress("");
          setChainId(null);
          return;
        }

        const currentChain = await ethereum.request({
          method: "eth_chainId",
        });

        setAddress(accountsArray[0]);
        setChainId(Number.parseInt(String(currentChain), 16));
        setError("");
      } catch {
        setAddress("");
        setChainId(null);
      }
    },
    [getEthereum]
  );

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

  const disconnect = useCallback(() => {
    localStorage.setItem("fundbridge-wallet-disconnected", "true");
    setAddress("");
    setChainId(null);
    setError("");
  }, []);

  useEffect(() => {
    const ethereum = getEthereum();

    if (!ethereum) {
      setReady(true);
      return;
    }

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];

      if (!accounts.length) {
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

    ethereum.on("accountsChanged", handleAccountsChanged);
    ethereum.on("chainChanged", handleChainChanged);

    async function initialize() {
      try {
        const manuallyDisconnected =
          localStorage.getItem("fundbridge-wallet-disconnected");

        if (manuallyDisconnected !== "true") {
          await syncWallet();
        }
      } finally {
        setReady(true);
      }
    }

    void initialize();

    return () => {
      ethereum.removeListener?.(
        "accountsChanged",
        handleAccountsChanged
      );
      ethereum.removeListener?.(
        "chainChanged",
        handleChainChanged
      );
    };
  }, [getEthereum, syncWallet]);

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
