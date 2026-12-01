
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title CrowdfundingEscrow
 * @notice Decentralized crowdfunding with milestone-based escrow.
 * @dev Funds are held by the contract. No platform owner has
 *      permission to withdraw campaign funds.
 */
contract CrowdfundingEscrow {

    uint256 public constant BASIS_POINTS = 10_000;
    uint256 public constant VOTING_PERIOD = 7 days;
    uint256 public constant MAX_MILESTONES = 10;
    uint256 public constant QUORUM_PERCENT = 50;
    uint256 public constant APPROVAL_PERCENT = 50;

    uint256 public campaignCount;

    enum CampaignStatus {
        Funding,
        Active,
        Failed,
        Completed
    }

    enum MilestoneStatus {
        Pending,
        Submitted,
        Approved,
        Rejected
    }

    struct Milestone {
        string description;
        string evidence;
        uint16 share;
        uint64 deadline;
        uint64 votingEndsAt;
        MilestoneStatus status;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 fundsAllocated;
    }

    struct Campaign {
        address payable creator;
        string title;
        string description;
        uint256 fundingGoal;
        uint256 totalRaised;
        uint256 totalReleased;
        uint256 totalRefundClaimed;
        uint256 contributorCount;
        uint256 refundClaimCount;
        uint64 fundingDeadline;
        uint256 currentMilestone;
        CampaignStatus status;
        bool exists;
        Milestone[] milestones;
    }

    mapping(uint256 => Campaign) public campaigns;

    mapping(uint256 => mapping(address => uint256))
        public contributions;

    mapping(uint256 => mapping(uint256 => mapping(address => bool)))
    public hasVoted;

    mapping(uint256 => mapping(address => bool))
        public hasClaimedRefund;

    // Reentrancy protection
    uint256 private unlocked = 1;

    modifier nonReentrant() {
        require(unlocked == 1, "Reentrant call");
        unlocked = 2;
        _;
        unlocked = 1;
    }

    modifier campaignExists(uint256 campaignId) {
        require(campaigns[campaignId].exists, "Campaign does not exist");
        _;
    }

    event CampaignCreated(
        uint256 indexed campaignId,
        address indexed creator,
        uint256 fundingGoal,
        uint64 fundingDeadline
    );

    event ContributionReceived(
        uint256 indexed campaignId,
        address indexed contributor,
        uint256 amount
    );

    event CampaignActivated(uint256 indexed campaignId);

    event CampaignFailed(uint256 indexed campaignId);

    event MilestoneSubmitted(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        string evidence
    );

    event VoteCast(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        address indexed voter,
        bool approved,
        uint256 votingPower
    );

    event MilestoneApproved(
        uint256 indexed campaignId,
        uint256 indexed milestoneId
    );

    event MilestoneRejected(
        uint256 indexed campaignId,
        uint256 indexed milestoneId
    );

    event FundsReleased(
        uint256 indexed campaignId,
        address indexed recipient,
        uint256 amount
    );

    event RefundClaimed(
        uint256 indexed campaignId,
        address indexed contributor,
        uint256 amount
    );

    event CampaignCompleted(uint256 indexed campaignId);

    /**
     * @notice Create a new crowdfunding campaign.
     * @param title Campaign title.
     * @param description Campaign description.
     * @param fundingGoal Minimum ETH required.
     * @param fundingDeadline Deadline for contributions.
     * @param milestoneDescriptions Descriptions of milestones.
     * @param milestoneShares Percentage allocations in basis points.
     * @param milestoneDeadlines Completion deadlines for milestones.
     */
    function createCampaign(
        string calldata title,
        string calldata description,
        uint256 fundingGoal,
        uint64 fundingDeadline,
        string[] calldata milestoneDescriptions,
        uint16[] calldata milestoneShares,
        uint64[] calldata milestoneDeadlines
    ) external returns (uint256) {

        require(bytes(title).length > 0, "Title required");
        require(fundingGoal > 0, "Invalid funding goal");
        require(
            fundingDeadline > block.timestamp,
            "Invalid funding deadline"
        );

        uint256 length = milestoneDescriptions.length;
        require(length <= MAX_MILESTONES, "Too many milestones");

        require(length > 0, "Milestones required");
        require(
            length == milestoneShares.length &&
            length == milestoneDeadlines.length,
            "Milestone arrays mismatch"
        );

        uint256 totalShares;
        uint64 previousDeadline = fundingDeadline;

        for (uint256 i = 0; i < length; i++) {
            require(
                bytes(milestoneDescriptions[i]).length > 0,
                "Milestone description required"
            );

            require(milestoneShares[i] > 0, "Invalid milestone share");

            require(
                milestoneDeadlines[i] > previousDeadline,
                "Milestone deadlines must increase"
            );

            totalShares += milestoneShares[i];
            previousDeadline = milestoneDeadlines[i];
        }

        require(
            totalShares == BASIS_POINTS,
            "Milestone shares must equal 100%"
        );

        campaignCount++;

        uint256 campaignId = campaignCount;

        Campaign storage campaign = campaigns[campaignId];

        campaign.creator = payable(msg.sender);
        campaign.title = title;
        campaign.description = description;
        campaign.fundingGoal = fundingGoal;
        campaign.fundingDeadline = fundingDeadline;
        campaign.status = CampaignStatus.Funding;
        campaign.exists = true;

        for (uint256 i = 0; i < length; i++) {
            campaign.milestones.push(
                Milestone({
                    description: milestoneDescriptions[i],
                    evidence: "",
                    share: milestoneShares[i],
                    deadline: milestoneDeadlines[i],
                    votingEndsAt: 0,
                    status: MilestoneStatus.Pending,
                    votesFor: 0,
                    votesAgainst: 0,
                    fundsAllocated: 0
                })
            );
        }

        emit CampaignCreated(
            campaignId,
            msg.sender,
            fundingGoal,
            fundingDeadline
        );

        return campaignId;
    }

    /**
     * @notice Contribute ETH to a campaign.
     */
    function contribute(uint256 campaignId)
        external
        payable
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(
            campaign.status == CampaignStatus.Funding,
            "Campaign not accepting funds"
        );

        require(
            block.timestamp < campaign.fundingDeadline,
            "Funding deadline passed"
        );

        require(msg.value > 0, "Contribution must be positive");

        if (contributions[campaignId][msg.sender] == 0) {
            campaign.contributorCount++;
        }

        contributions[campaignId][msg.sender] += msg.value;
        campaign.totalRaised += msg.value;

        emit ContributionReceived(
            campaignId,
            msg.sender,
            msg.value
        );
    }

    /**
     * @notice Finalize funding after the deadline.
     * Anyone can call this function.
     */
    function finalizeFunding(uint256 campaignId)
        external
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(
            campaign.status == CampaignStatus.Funding,
            "Funding already finalized"
        );

        require(
            block.timestamp >= campaign.fundingDeadline,
            "Funding deadline not reached"
        );

        if (campaign.totalRaised >= campaign.fundingGoal) {

            campaign.status = CampaignStatus.Active;

            uint256 length = campaign.milestones.length;

            for (uint256 i = 0; i < length; i++) {
                campaign.milestones[i].fundsAllocated =
                    (campaign.totalRaised * campaign.milestones[i].share)
                    / BASIS_POINTS;
            }

            // Assign rounding remainder to final milestone.
            campaign.milestones[length - 1].fundsAllocated =
                campaign.totalRaised -
                _sumPreviousAllocations(campaignId);

            emit CampaignActivated(campaignId);

        } else {

            campaign.status = CampaignStatus.Failed;

            emit CampaignFailed(campaignId);
        }
    }

    function _sumPreviousAllocations(uint256 campaignId)
        internal
        view
        returns (uint256 total)
    {
        Campaign storage campaign = campaigns[campaignId];

        for (uint256 i = 0; i < campaign.milestones.length - 1; i++) {
            total += campaign.milestones[i].fundsAllocated;
        }
    }

    /**
     * @notice Creator submits evidence for the current milestone.
     */
    function submitMilestone(
        uint256 campaignId,
        string calldata evidence
    )
        external
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(msg.sender == campaign.creator, "Only creator");
        require(campaign.status == CampaignStatus.Active, "Not active");
        require(bytes(evidence).length > 0, "Evidence required");

        uint256 milestoneId = campaign.currentMilestone;

        Milestone storage milestone =
            campaign.milestones[milestoneId];

        require(
            milestone.status == MilestoneStatus.Pending,
            "Milestone not pending"
        );

        require(
            block.timestamp <= milestone.deadline,
            "Milestone deadline passed"
        );

        milestone.evidence = evidence;
        milestone.status = MilestoneStatus.Submitted;
        milestone.votingEndsAt = uint64(block.timestamp + VOTING_PERIOD);

        emit MilestoneSubmitted(
            campaignId,
            milestoneId,
            evidence
        );
    }

    /**
     * @notice Contributors vote on submitted milestone evidence.
     * Voting power is proportional to contribution.
     */
    function voteOnMilestone(
        uint256 campaignId,
        bool approve
    )
        external
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(campaign.status == CampaignStatus.Active, "Not active");

        uint256 milestoneId = campaign.currentMilestone;

        Milestone storage milestone =
            campaign.milestones[milestoneId];

        require(
            milestone.status == MilestoneStatus.Submitted,
            "Milestone not submitted"
        );

        require(
            block.timestamp < milestone.votingEndsAt,
            "Voting period ended"
        );

        uint256 votingPower = contributions[campaignId][msg.sender];

        require(votingPower > 0, "Contributors only");

        require(
    !hasVoted[campaignId][milestoneId][msg.sender],
    "Already voted"
);

hasVoted[campaignId][milestoneId][msg.sender] = true;

        if (approve) {
            milestone.votesFor += votingPower;
        } else {
            milestone.votesAgainst += votingPower;
        }

        emit VoteCast(
            campaignId,
            milestoneId,
            msg.sender,
            approve,
            votingPower
        );
    }

    /**
     * @notice Finalize milestone voting.
     * Anyone can call after voting closes.
     */
    function finalizeMilestone(uint256 campaignId)
        external
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(campaign.status == CampaignStatus.Active, "Not active");

        uint256 milestoneId = campaign.currentMilestone;

        Milestone storage milestone =
            campaign.milestones[milestoneId];

        require(
            milestone.status == MilestoneStatus.Submitted,
            "Milestone not submitted"
        );

        require(
            block.timestamp >= milestone.votingEndsAt,
            "Voting still active"
        );

        uint256 totalVotes =
            milestone.votesFor + milestone.votesAgainst;

        bool quorumReached =
            totalVotes * 100 >=
            campaign.totalRaised * QUORUM_PERCENT;

        bool approvalReached =
            totalVotes > 0 &&
            milestone.votesFor * 100 >
            totalVotes * APPROVAL_PERCENT;

        if (quorumReached && approvalReached) {
    milestone.status = MilestoneStatus.Approved;

            emit MilestoneApproved(campaignId, milestoneId);

        } else {

            milestone.status = MilestoneStatus.Rejected;
            campaign.status = CampaignStatus.Failed;

            emit MilestoneRejected(campaignId, milestoneId);
            emit CampaignFailed(campaignId);
        }
    }

    /**
     * @notice Creator withdraws approved milestone allocation.
     */
    function withdrawMilestoneFunds(
    uint256 campaignId,
    address payable recipient
)
    external
    nonReentrant
    campaignExists(campaignId)
{
    Campaign storage campaign = campaigns[campaignId];

    require(msg.sender == campaign.creator, "Only creator");
    require(recipient != address(0), "Invalid recipient");
    require(
        campaign.status == CampaignStatus.Active,
        "Campaign not active"
    );

    uint256 milestoneId = campaign.currentMilestone;

    Milestone storage milestone =
        campaign.milestones[milestoneId];

    require(
        milestone.status == MilestoneStatus.Approved,
        "Milestone not approved"
    );

    uint256 amount = milestone.fundsAllocated;

    // Update state before transferring ETH
    campaign.totalReleased += amount;
    campaign.currentMilestone++;

    if (campaign.currentMilestone == campaign.milestones.length) {
        campaign.status = CampaignStatus.Completed;
        emit CampaignCompleted(campaignId);
    }

    // Transfer ETH after state updates
    (bool success, ) = recipient.call{value: amount}("");
    require(success, "Transfer failed");

    emit FundsReleased(campaignId, recipient, amount);
}

    /**
     * @notice Mark a campaign failed if its creator misses
     * the current milestone deadline without submitting evidence.
     */
    function markMilestoneFailed(uint256 campaignId)
        external
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(
            campaign.status == CampaignStatus.Active,
            "Campaign not active"
        );

        Milestone storage milestone =
            campaign.milestones[campaign.currentMilestone];

        require(
            milestone.status == MilestoneStatus.Pending,
            "Milestone already submitted"
        );

        require(
            block.timestamp > milestone.deadline,
            "Deadline not passed"
        );

        campaign.status = CampaignStatus.Failed;

        emit CampaignFailed(campaignId);
    }

    /**
     * @notice Contributors claim their eligible refunds.
     * Refunds are available after funding failure or
     * milestone failure/rejection.
     */
    function claimRefund(uint256 campaignId)
        external
        nonReentrant
        campaignExists(campaignId)
    {
        Campaign storage campaign = campaigns[campaignId];

        require(
            campaign.status == CampaignStatus.Failed,
            "Refund unavailable"
        );

        uint256 contribution =
            contributions[campaignId][msg.sender];

        require(contribution > 0, "No contribution");

        require(
            !hasClaimedRefund[campaignId][msg.sender],
            "Already refunded"
        );

        hasClaimedRefund[campaignId][msg.sender] = true;

        uint256 refundPool =
            campaign.totalRaised - campaign.totalReleased;

        uint256 amount =
            (contribution * refundPool) / campaign.totalRaised;

        campaign.refundClaimCount++;

        // Give any rounding remainder to the final claimant.
        if (
            campaign.refundClaimCount == campaign.contributorCount
        ) {
            amount = refundPool - campaign.totalRefundClaimed;
        }

        campaign.totalRefundClaimed += amount;

        (bool success, ) = payable(msg.sender).call{value: amount}("");

        require(success, "Refund transfer failed");

        emit RefundClaimed(campaignId, msg.sender, amount);
    }

    /**
     * @notice Read complete campaign information.
     */
    function getCampaign(uint256 campaignId)
        external
        view
        campaignExists(campaignId)
        returns (
            address creator,
            string memory title,
            string memory description,
            uint256 fundingGoal,
            uint256 totalRaised,
            uint256 totalReleased,
            uint64 fundingDeadline,
            uint256 currentMilestone,
            CampaignStatus status
        )
    {
        Campaign storage campaign = campaigns[campaignId];

        return (
            campaign.creator,
            campaign.title,
            campaign.description,
            campaign.fundingGoal,
            campaign.totalRaised,
            campaign.totalReleased,
            campaign.fundingDeadline,
            campaign.currentMilestone,
            campaign.status
        );
    }

    /**
     * @notice Read milestone information.
     */
    function getMilestones(uint256 campaignId)
        external
        view
        campaignExists(campaignId)
        returns (Milestone[] memory)
    {
        return campaigns[campaignId].milestones;
    }

    /**
     * @notice Check a contributor's contribution.
     */
    function getContribution(
        uint256 campaignId,
        address contributor
    )
        external
        view
        campaignExists(campaignId)
        returns (uint256)
    {
        return contributions[campaignId][contributor];
    }
}
