import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getEventCampaignId,
  isCampaignEventBlocked
} from "../src/blockchain/projection-queue.js";

describe("Projection queue isolation", () => {
  it("extracts a valid campaign ID from event arguments", () => {
    assert.equal(
      getEventCampaignId({ campaignId: "42" }),
      "42"
    );
  });

  it("rejects missing or malformed campaign IDs", () => {
    assert.equal(getEventCampaignId(null), null);
    assert.equal(getEventCampaignId({}), null);
    assert.equal(getEventCampaignId({ campaignId: 0 }), null);
    assert.equal(getEventCampaignId({ campaignId: "0" }), null);
    assert.equal(getEventCampaignId({ campaignId: "4x" }), null);
  });

  it("defers later events from a campaign that has a failed event", () => {
    const blocked = new Set(["42"]);

    assert.equal(
      isCampaignEventBlocked({ campaignId: "42" }, blocked),
      true
    );
  });

  it("does not block events from unrelated campaigns", () => {
    const blocked = new Set(["42"]);

    assert.equal(
      isCampaignEventBlocked({ campaignId: "43" }, blocked),
      false
    );
  });

  it("does not block events when their campaign cannot be identified", () => {
    const blocked = new Set(["42"]);

    assert.equal(isCampaignEventBlocked({}, blocked), false);
  });
});
