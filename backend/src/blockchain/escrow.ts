import {
  Contract,
  isAddress,
  type InterfaceAbi
} from "ethers";

import abiJson from "./abi/CrowdfundingEscrow.json" with {
  type: "json"
};

import { provider } from "./provider.js";

function getContractAddress(): string {
  const address = process.env.CONTRACT_ADDRESS;

  if (!address || !isAddress(address)) {
    throw new Error("Invalid or missing CONTRACT_ADDRESS");
  }

  return address;
}

export const contractAddress: string = getContractAddress();

const abi = abiJson as InterfaceAbi;

export const escrowContract = new Contract(
  contractAddress,
  abi,
  provider
);
