import { ethers } from "ethers";
import { createEVMClient } from "@metamask/connect-evm";

const SEPOLIA_CHAIN_ID = 11155111n;
const SEPOLIA_CHAIN_HEX = "0xaa36a7" as const;

const SEPOLIA_RPC =
  "https://ethereum-sepolia-rpc.publicnode.com";

export type FundBridgeProvider = {
  request: (args: {
    method: string;
    params?: unknown[];
  }) => Promise<unknown>;

  on?: (
    event: string,
    listener: (...args: unknown[]) => void
  ) => void;

  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void
  ) => void;
};

type WalletWindow = Window & {
  ethereum?: FundBridgeProvider;
};

type MetaMaskClient = Awaited<
  ReturnType<typeof createEVMClient>
>;

let activeProvider: FundBridgeProvider | null = null;
let metamaskClientPromise: Promise<MetaMaskClient> | null = null;

function getInjectedProvider() {
  if (typeof window === "undefined") return undefined;

  return (window as WalletWindow).ethereum;
}

async function getMetaMaskClient(): Promise<MetaMaskClient> {
  if (!metamaskClientPromise) {
    metamaskClientPromise = createEVMClient({
      dapp: {
        name: "FundBridge",
        url: window.location.origin,
      },
      api: {
        supportedNetworks: {
          [SEPOLIA_CHAIN_HEX]: SEPOLIA_RPC,
        },
      },
      analytics: {
        enabled: false,
      },
    }).catch((error) => {
      metamaskClientPromise = null;
      throw error;
    });
  }

  return metamaskClientPromise;
}

export async function getWalletProvider(): Promise<FundBridgeProvider> {
  if (activeProvider) {
    return activeProvider;
  }

  const injected = getInjectedProvider();

  if (injected) {
    activeProvider = injected;
    return injected;
  }

  if (typeof window === "undefined") {
    throw new Error("Wallet connection is only available in a browser.");
  }

  const client = await getMetaMaskClient();

  activeProvider = client.getProvider() as unknown as FundBridgeProvider;

  return activeProvider;
}

export async function disconnectWallet(): Promise<void> {
  const injected = getInjectedProvider();

  if (
    activeProvider &&
    activeProvider !== injected &&
    metamaskClientPromise
  ) {
    const client = await metamaskClientPromise;
    await client.disconnect();
    activeProvider = null;
  }
}

export async function getBrowserProvider() {
  const walletProvider = await getWalletProvider();

  return new ethers.BrowserProvider(
    walletProvider as unknown as ConstructorParameters<
      typeof ethers.BrowserProvider
    >[0]
  );
}

export const connectWallet = async () => {
  if (typeof window === "undefined") {
    throw new Error("Wallet connection is only available in a browser.");
  }

  const injected = getInjectedProvider();

  if (injected) {
    activeProvider = injected;

    await injected.request({
      method: "eth_requestAccounts",
    });
  } else {
    const client = await getMetaMaskClient();

    const result = await client.connect({
      chainIds: [SEPOLIA_CHAIN_HEX],
    });

    if (!result.accounts.length) {
      throw new Error("No wallet account was returned.");
    }

    activeProvider = client.getProvider() as unknown as FundBridgeProvider;
  }

  const provider = await getBrowserProvider();
  const network = await provider.getNetwork();

  if (network.chainId !== SEPOLIA_CHAIN_ID) {
    throw new Error("Please switch MetaMask to the Sepolia test network.");
  }

  const signer = await provider.getSigner();
  const address = await signer.getAddress();

  return { provider, signer, address };
};
