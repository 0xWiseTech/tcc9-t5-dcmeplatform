// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {CrowdfundingEscrow} from "../src/crowdfundingescrow.sol";

contract DeployCrowdfundingEscrow is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(deployerKey);

        CrowdfundingEscrow escrow = new CrowdfundingEscrow();

        vm.stopBroadcast();

        console.log("CrowdfundingEscrow deployed at:", address(escrow));
    }
}
