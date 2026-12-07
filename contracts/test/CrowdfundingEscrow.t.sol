
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CrowdfundingEscrow} from "../src/crowdfundingescrow.sol";

contract RejectEther {
    receive() external payable {
        revert("I reject ETH");
    }
}
contract ReentrantCreator {
    CrowdfundingEscrow public escrow;
    uint256 public campaignId;

    bool public reentryAttempted;
    bool public reentryBlocked;

    constructor(CrowdfundingEscrow _escrow) {
        escrow = _escrow;
    }

    function createCampaign() external {
        string[] memory descriptions = new string[](1);
        descriptions[0] = "Complete project development";

        uint16[] memory shares = new uint16[](1);
        shares[0] = 10000;

        uint64[] memory deadlines = new uint64[](1);
        deadlines[0] = uint64(block.timestamp + 30 days);

        campaignId = escrow.createCampaign(
            "Reentrancy Test",
            "Testing reentrancy protection",
            10 ether,
            uint64(block.timestamp + 1 days),
            descriptions,
            shares,
            deadlines
        );
    }

    function finalizeFunding() external {
        escrow.finalizeFunding(campaignId);
    }

    function submitMilestone() external {
        escrow.submitMilestone(campaignId, "Evidence");
    }

    function withdraw() external {
        escrow.withdrawMilestoneFunds(
            campaignId,
            payable(address(this))
        );
    }

    receive() external payable {
        reentryAttempted = true;

        (bool success, ) = address(escrow).call(
            abi.encodeWithSignature(
                "withdrawMilestoneFunds(uint256,address)",
                campaignId,
                address(this)
            )
        );

        reentryBlocked = !success;
    }
}
contract CrowdfundingEscrowTest is Test {
    CrowdfundingEscrow public escrow;

    address public creator = address(this);
    address public alice = address(0xA11CE);
    address public bob = address(0xB0B);

    uint256 public constant GOAL = 10 ether;

    function setUp() public {
        escrow = new CrowdfundingEscrow();

        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
    }

    receive() external payable {}

    function createTestCampaign()
        internal
        returns (uint256 campaignId)
    {
        string[] memory descriptions = new string[](1);
        descriptions[0] = "Complete project development";

        uint16[] memory shares = new uint16[](1);
        shares[0] = 10000;

        uint64[] memory deadlines = new uint64[](1);
        deadlines[0] = uint64(block.timestamp + 30 days);

        campaignId = escrow.createCampaign(
            "Test Crowdfunding",
            "A test crowdfunding campaign",
            GOAL,
            uint64(block.timestamp + 1 days),
            descriptions,
            shares,
            deadlines
        );
    }

    // TEST 1: Campaign creation

    function testCreateCampaign() public {
        uint256 campaignId = createTestCampaign();

        assertEq(campaignId, 1);
        assertEq(escrow.campaignCount(), 1);

        (
            address campaignCreator,
            ,
            ,
            uint256 fundingGoal,
            ,
            ,
            ,
            ,
            CrowdfundingEscrow.CampaignStatus status
        ) = escrow.getCampaign(campaignId);

        assertEq(campaignCreator, creator);
        assertEq(fundingGoal, GOAL);
        assertEq(
            uint256(status),
            uint256(CrowdfundingEscrow.CampaignStatus.Funding)
        );
    }

    // TEST 2: ETH contribution

    function testContribution() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 5 ether}(campaignId);

        assertEq(
            escrow.getContribution(campaignId, alice),
            5 ether
        );

        (
            ,
            ,
            ,
            ,
            uint256 totalRaised,
            ,
            ,
            ,
        ) = escrow.getCampaign(campaignId);

        assertEq(totalRaised, 5 ether);
    }

    // TEST 3: Successful funding

    function testSuccessfulFunding() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 10 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        (
            ,
            ,
            ,
            ,
            ,
            ,
            ,
            ,
            CrowdfundingEscrow.CampaignStatus status
        ) = escrow.getCampaign(campaignId);

        assertEq(
            uint256(status),
            uint256(CrowdfundingEscrow.CampaignStatus.Active)
        );
    }

    // TEST 4: Failed funding

    function test_FailedFunding() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 2 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        (
            ,
            ,
            ,
            ,
            ,
            ,
            ,
            ,
            CrowdfundingEscrow.CampaignStatus status
        ) = escrow.getCampaign(campaignId);

        assertEq(
            uint256(status),
            uint256(CrowdfundingEscrow.CampaignStatus.Failed)
        );
    }

    // TEST 5: Refund after failed funding

    function testRefundAfterFailedFunding() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 2 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        uint256 balanceBefore = alice.balance;

        vm.prank(alice);
        escrow.claimRefund(campaignId);

        assertEq(alice.balance, balanceBefore + 2 ether);

        assertTrue(
            escrow.hasClaimedRefund(campaignId, alice)
        );
    }

    // TEST 6: Milestone submission

    function testMilestoneSubmission() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 10 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        escrow.submitMilestone(
            campaignId,
            "https://example.com/project-evidence"
        );

        CrowdfundingEscrow.Milestone[] memory milestones =
            escrow.getMilestones(campaignId);

        assertEq(
            uint256(milestones[0].status),
            uint256(CrowdfundingEscrow.MilestoneStatus.Submitted)
        );
    }

    // TEST 7: Milestone voting and approval

    function testMilestoneApproval() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 10 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        escrow.submitMilestone(
            campaignId,
            "https://example.com/project-evidence"
        );

        vm.prank(alice);
        escrow.voteOnMilestone(campaignId, true);

        CrowdfundingEscrow.Milestone[] memory milestones =
            escrow.getMilestones(campaignId);

        vm.warp(milestones[0].votingEndsAt);

        escrow.finalizeMilestone(campaignId);

        milestones = escrow.getMilestones(campaignId);

        assertEq(
            uint256(milestones[0].status),
            uint256(CrowdfundingEscrow.MilestoneStatus.Approved)
        );
    }

    // TEST 8: Creator withdraws approved funds

    function testMilestoneWithdrawal() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 10 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        escrow.submitMilestone(
            campaignId,
            "https://example.com/project-evidence"
        );

        vm.prank(alice);
        escrow.voteOnMilestone(campaignId, true);

        CrowdfundingEscrow.Milestone[] memory milestones =
            escrow.getMilestones(campaignId);

        vm.warp(milestones[0].votingEndsAt);

        escrow.finalizeMilestone(campaignId);

        uint256 balanceBefore = address(this).balance;

        escrow.withdrawMilestoneFunds(campaignId, payable(creator));

        assertEq(
            address(this).balance,
            balanceBefore + 10 ether
        );

        (
            ,
            ,
            ,
            ,
            ,
            uint256 totalReleased,
            ,
            ,
        ) = escrow.getCampaign(campaignId);

        assertEq(totalReleased, 10 ether);
    }

    // TEST 9: Refund after milestone rejection

    function testRefundAfterMilestoneRejection() public {
        uint256 campaignId = createTestCampaign();

        vm.prank(alice);
        escrow.contribute{value: 10 ether}(campaignId);

        vm.warp(block.timestamp + 1 days);

        escrow.finalizeFunding(campaignId);

        escrow.submitMilestone(
            campaignId,
            "https://example.com/project-evidence"
        );

        vm.prank(alice);
        escrow.voteOnMilestone(campaignId, false);

        CrowdfundingEscrow.Milestone[] memory milestones =
            escrow.getMilestones(campaignId);

        vm.warp(milestones[0].votingEndsAt);

        escrow.finalizeMilestone(campaignId);

        uint256 balanceBefore = alice.balance;

        vm.prank(alice);
        escrow.claimRefund(campaignId);

        assertEq(alice.balance, balanceBefore + 10 ether);
    }
    function createTwoMilestoneCampaign()
    internal
    returns (uint256 campaignId)
{
    string[] memory descriptions = new string[](2);
    descriptions[0] = "Complete first phase";
    descriptions[1] = "Complete second phase";

    uint16[] memory shares = new uint16[](2);
    shares[0] = 5000;
    shares[1] = 5000;

    uint64[] memory deadlines = new uint64[](2);
    deadlines[0] = uint64(block.timestamp + 30 days);
    deadlines[1] = uint64(block.timestamp + 60 days);

    campaignId = escrow.createCampaign(
        "Two Milestone Campaign",
        "Testing votes across milestones",
        GOAL,
        uint64(block.timestamp + 1 days),
        descriptions,
        shares,
        deadlines
    );
}
// TEST 10: Contributor can vote on each milestone
function testCanVoteOnEachMilestone() public {
    uint256 campaignId = createTwoMilestoneCampaign();

    vm.prank(alice);
    escrow.contribute{value: 10 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    // Vote on the first milestone
    escrow.submitMilestone(campaignId, "First milestone evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    // A second vote on the same milestone must fail
    vm.prank(alice);
    vm.expectRevert(bytes("Already voted"));
    escrow.voteOnMilestone(campaignId, true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(campaignId);
    escrow.withdrawMilestoneFunds(campaignId, payable(creator));

    // Vote on the second milestone
    escrow.submitMilestone(campaignId, "Second milestone evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    milestones = escrow.getMilestones(campaignId);

    assertEq(milestones[1].votesFor, 10 ether);
    assertTrue(escrow.hasVoted(campaignId, 1, alice));
}

// TEST 11: Reject campaigns with more than 10 milestones
function testRejectsMoreThanTenMilestones() public {
    string[] memory descriptions = new string[](11);
    uint16[] memory shares = new uint16[](11);
    uint64[] memory deadlines = new uint64[](11);

    for (uint256 i = 0; i < 11; i++) {
        descriptions[i] = "Complete project phase";
        shares[i] = i == 10 ? 910 : 909;
        deadlines[i] = uint64(
            block.timestamp + (i + 2) * 30 days
        );
    }

    vm.expectRevert(bytes("Too many milestones"));

    escrow.createCampaign(
        "Eleven Milestone Campaign",
        "Testing the milestone limit",
        GOAL,
        uint64(block.timestamp + 1 days),
        descriptions,
        shares,
        deadlines
    );
}
function testWithdrawalToAlternativeRecipient() public {
    uint256 campaignId = createTestCampaign();

    vm.prank(alice);
    escrow.contribute{value: 10 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    escrow.submitMilestone(campaignId, "Evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    uint256 balanceBefore = bob.balance;

    escrow.withdrawMilestoneFunds(campaignId, payable(bob));

    assertEq(bob.balance, balanceBefore + 10 ether);
}
function testWithdrawalFailsIfRecipientRejectsETH() public {
    uint256 campaignId = createTestCampaign();

    vm.prank(alice);
    escrow.contribute{value: 10 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    escrow.submitMilestone(campaignId, "Evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    RejectEther rejector = new RejectEther();

    vm.expectRevert(bytes("Transfer failed"));

    escrow.withdrawMilestoneFunds(
        campaignId,
        payable(address(rejector))
    );

    assertEq(address(escrow).balance, 10 ether);
    assertEq(address(rejector).balance, 0);
}
function testWithdrawalBlocksReentrancy() public {
    ReentrantCreator attacker = new ReentrantCreator(escrow);

    attacker.createCampaign();

    vm.prank(alice);
    escrow.contribute{value: 10 ether}(attacker.campaignId());

    vm.warp(block.timestamp + 1 days);
    attacker.finalizeFunding();

    attacker.submitMilestone();

    vm.prank(alice);
    escrow.voteOnMilestone(attacker.campaignId(), true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(attacker.campaignId());

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(attacker.campaignId());

    attacker.withdraw();

    assertTrue(attacker.reentryAttempted());
    assertTrue(attacker.reentryBlocked());

    assertEq(address(attacker).balance, 10 ether);
    assertEq(address(escrow).balance, 0);
}
function testRefundRoundingGoesToFinalClaimant() public {
    string[] memory descriptions = new string[](2);
    descriptions[0] = "First milestone";
    descriptions[1] = "Second milestone";

    uint16[] memory shares = new uint16[](2);
    shares[0] = 5000;
    shares[1] = 5000;

    uint64[] memory deadlines = new uint64[](2);
    deadlines[0] = uint64(block.timestamp + 30 days);
    deadlines[1] = uint64(block.timestamp + 60 days);

    uint256 campaignId = escrow.createCampaign(
        "Refund Rounding Test",
        "Testing final claimant rounding",
        3,
        uint64(block.timestamp + 1 days),
        descriptions,
        shares,
        deadlines
    );

    vm.prank(alice);
    escrow.contribute{value: 1}(campaignId);

    vm.prank(bob);
    escrow.contribute{value: 2}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    // Approve and release the first milestone.
    escrow.submitMilestone(campaignId, "First milestone evidence");

    vm.prank(bob);
    escrow.voteOnMilestone(campaignId, true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    escrow.withdrawMilestoneFunds(campaignId, payable(creator));

    // Reject the second milestone.
    escrow.submitMilestone(campaignId, "Second milestone evidence");

    vm.prank(bob);
    escrow.voteOnMilestone(campaignId, false);

    milestones = escrow.getMilestones(campaignId);

    vm.warp(milestones[1].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    uint256 aliceBefore = alice.balance;
    uint256 bobBefore = bob.balance;

    // Alice claims first.
    vm.prank(alice);
    escrow.claimRefund(campaignId);

    assertEq(alice.balance, aliceBefore);

    // Bob claims last and receives the rounding remainder.
    vm.prank(bob);
    escrow.claimRefund(campaignId);

    assertEq(bob.balance, bobBefore + 2);
    assertEq(address(escrow).balance, 0);
}
function testRefundAfterMissedMilestoneDeadline() public {
    uint256 campaignId = createTestCampaign();

    vm.prank(alice);
    escrow.contribute{value: 10 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(uint256(milestones[0].deadline) + 1);

    escrow.markMilestoneFailed(campaignId);

    (
        ,
        ,
        ,
        ,
        ,
        ,
        ,
        ,
        CrowdfundingEscrow.CampaignStatus status
    ) = escrow.getCampaign(campaignId);

    assertEq(
        uint256(status),
        uint256(CrowdfundingEscrow.CampaignStatus.Failed)
    );

    uint256 balanceBefore = alice.balance;

    vm.prank(alice);
    escrow.claimRefund(campaignId);

    assertEq(alice.balance, balanceBefore + 10 ether);
}
function testCannotClaimRefundTwice() public {
    uint256 campaignId = createTestCampaign();

    vm.prank(alice);
    escrow.contribute{value: 2 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    // First refund claim should succeed
    vm.prank(alice);
    escrow.claimRefund(campaignId);

    assertTrue(escrow.hasClaimedRefund(campaignId, alice));

    // Second refund claim should fail
    vm.prank(alice);
    vm.expectRevert(bytes("Already refunded"));
    escrow.claimRefund(campaignId);
}
function testNonContributorCannotClaimRefund() public {
    uint256 campaignId = createTestCampaign();

    vm.prank(alice);
    escrow.contribute{value: 2 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    vm.prank(bob);
    vm.expectRevert(bytes("No contribution"));
    escrow.claimRefund(campaignId);
}

function testCampaignCompletesAfterFinalMilestoneWithdrawal() public {
    uint256 campaignId = createTwoMilestoneCampaign();

    // Fund the campaign and activate it.
    vm.prank(alice);
    escrow.contribute{value: 10 ether}(campaignId);

    vm.warp(block.timestamp + 1 days);
    escrow.finalizeFunding(campaignId);

    // Complete and withdraw the first milestone.
    escrow.submitMilestone(campaignId, "First milestone evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    CrowdfundingEscrow.Milestone[] memory milestones =
        escrow.getMilestones(campaignId);

    vm.warp(milestones[0].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    uint256 balanceBefore = address(this).balance;
    escrow.withdrawMilestoneFunds(campaignId, payable(creator));

    assertEq(address(this).balance, balanceBefore + 5 ether);

    // Complete and withdraw the second milestone.
    escrow.submitMilestone(campaignId, "Second milestone evidence");

    vm.prank(alice);
    escrow.voteOnMilestone(campaignId, true);

    milestones = escrow.getMilestones(campaignId);

    vm.warp(milestones[1].votingEndsAt);
    escrow.finalizeMilestone(campaignId);

    balanceBefore = address(this).balance;
    escrow.withdrawMilestoneFunds(campaignId, payable(creator));

    assertEq(address(this).balance, balanceBefore + 5 ether);

    // Verify the campaign is completed and all funds were released.
    (
        ,
        ,
        ,
        ,
        ,
        uint256 totalReleased,
        ,
        ,
        CrowdfundingEscrow.CampaignStatus status
    ) = escrow.getCampaign(campaignId);

    assertEq(
        uint256(status),
        uint256(CrowdfundingEscrow.CampaignStatus.Completed)
    );
    assertEq(totalReleased, 10 ether);
}

}
