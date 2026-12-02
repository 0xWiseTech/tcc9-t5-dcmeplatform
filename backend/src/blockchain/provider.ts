import "dotenv/config";

import {
  JsonRpcProvider,
  isAddress
} from "ethers";

function getRequiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not configured`);
  }

  return value;
}

const rpcUrl = getRequiredEnv("SEPOLIA_RPC_URL");
const contractAddress = getRequiredEnv("CONTRACT_ADDRESS");

const expectedChainId = BigInt(
  process.env.CHAIN_ID ?? "11155111"
);

if (!isAddress(contractAddress)) {
  throw new Error("Invalid CONTRACT_ADDRESS");
}

export const provider = new JsonRpcProvider(rpcUrl);

export async function verifyBlockchainConnection() {
  const network = await provider.getNetwork();

  if (network.chainId !== expectedChainId) {
    throw new Error(
      `Wrong network. Expected ${expectedChainId}, received ${network.chainId}`
    );
  }

  const [blockNumber, bytecode] = await Promise.all([
    provider.getBlockNumber(),
    provider.getCode(contractAddress)
  ]);

  if (bytecode === "0x") {
    throw new Error("No contract deployed at configured address");
  }

  return {
    network: "Ethereum Sepolia",
    chainId: network.chainId.toString(),
    blockNumber,
    contractAddress,
    contractDeployed: true
  };
}
