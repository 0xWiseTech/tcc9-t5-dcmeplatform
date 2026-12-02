import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { Server } from "node:http";
import app from "../src/app.js";
import { prisma } from "../src/database/prisma.js";

let server: Server | undefined;
let baseUrl = "";

const contributorWallet =
  "0x04412538E87da50C5172D9544C727baA35bBCd7A";

before(async () => {
  server = app.listen(0);

  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.once("listening", resolve);
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Unable to determine test server address");
  }

  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server!.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  await prisma.$disconnect();
});

describe("Backend integration tests", () => {
  it("GET /health/live returns a successful response", async () => {
    const response = await fetch(`${baseUrl}/health/live`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: "ok",
      service: "tcc9-t5-dcmeplatform-backend"
    });

    assert.equal(response.headers.get("x-powered-by"), null);
  });

  it("GET /health/ready confirms database connectivity", async () => {
    const response = await fetch(`${baseUrl}/health/ready`);
    const body = await response.json() as {
      status: string;
      checks: { database: string };
    };

    assert.equal(response.status, 200);
    assert.equal(body.status, "ready");
    assert.equal(body.checks.database, "connected");
  });

  it("GET milestone evidence returns indexed blockchain evidence", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/1/milestones/0/evidence`
    );

    const body = await response.json() as {
      campaignId: string;
      milestone: { id: number };
      data: Array<{
        reference: string;
        eventName: string | null;
        transactionHash: string | null;
        blockNumber: string | null;
      }>;
    };

    assert.equal(response.status, 200);
    assert.equal(body.campaignId, "1");
    assert.equal(body.milestone.id, 0);
    assert.ok(body.data.length > 0);

    const evidence = body.data[0]!;

    assert.match(evidence.reference, /Project planning completed/i);
    assert.equal(evidence.eventName, "MilestoneSubmitted");
    assert.match(
      evidence.transactionHash ?? "",
      /^0x[a-fA-F0-9]{64}$/
    );
    assert.match(evidence.blockNumber ?? "", /^\d+$/);
  });

  it("rejects an invalid campaign ID on the campaign API", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/invalid/milestones/0/evidence`
    );

    assert.equal(response.status, 400);
  });

  it("returns 404 for a campaign that does not exist", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/999999999/milestones/0/evidence`
    );

    assert.equal(response.status, 404);
  });

  it("GET blockchain campaign count returns a valid count", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaign-count`
    );

    const body = await response.json() as {
      campaignCount: string;
    };

    assert.equal(response.status, 200);
    assert.match(body.campaignCount, /^\d+$/);
    assert.ok(BigInt(body.campaignCount) >= 1n);
  });

  it("GET blockchain campaign details returns campaign and milestones", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/1`
    );

    const body = await response.json() as {
      campaign: {
        id: string;
        title: string;
        status: string;
      };
      milestones: Array<{
        id: number;
        description: string;
        status: string;
      }>;
    };

    assert.equal(response.status, 200);
    assert.equal(body.campaign.id, "1");
    assert.equal(body.campaign.title, "Community Development Test");
    assert.ok(body.campaign.status.length > 0);
    assert.equal(body.milestones.length, 2);
    assert.equal(body.milestones[0]!.id, 0);
    assert.equal(body.milestones[0]!.description, "Complete project planning");
  });

  it("GET contributor balance returns the on-chain contribution", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/1/contributions/${contributorWallet}`
    );

    const body = await response.json() as {
      campaignId: string;
      wallet: string;
      contributionWei: string;
    };

    assert.equal(response.status, 200);
    assert.equal(body.campaignId, "1");
    assert.equal(body.wallet.toLowerCase(), contributorWallet.toLowerCase());
    assert.equal(body.contributionWei, "20000000000000000");
  });

  it("GET contributor vote status confirms the recorded vote", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/1/milestones/0/votes/${contributorWallet}`
    );

    const body = await response.json() as {
      campaignId: string;
      milestoneId: string;
      wallet: string;
      hasVoted: boolean;
    };

    assert.equal(response.status, 200);
    assert.equal(body.campaignId, "1");
    assert.equal(body.milestoneId, "0");
    assert.equal(body.hasVoted, true);
  });

  it("rejects an invalid blockchain campaign ID", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/invalid`
    );

    assert.equal(response.status, 400);
  });

  it("rejects an invalid contributor wallet address", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/1/contributions/invalid-wallet`
    );

    assert.equal(response.status, 400);
  });

  it("rejects an invalid milestone ID in vote status", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/blockchain/campaigns/1/milestones/invalid/votes/${contributorWallet}`
    );

    assert.equal(response.status, 400);
  });
});

describe("Campaign API integration tests", () => {
  it("GET /api/v1/campaigns returns the indexed campaign list", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns?page=1&limit=20`
    );

    const body = await response.json() as {
      data: Array<{ campaignId: string }>;
      pagination: { total: number };
    };

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.some((campaign) => campaign.campaignId === "1"));
    assert.ok(body.pagination.total >= 1);
  });

  it("GET /api/v1/campaigns/1 returns campaign details", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/1`
    );

    const body = await response.json() as {
      data: {
        campaignId: string;
        title: string;
        milestones: Array<{ id: number }>;
      };
    };

    assert.equal(response.status, 200);
    assert.equal(body.data.campaignId, "1");
    assert.equal(body.data.title, "Community Development Test");
    assert.equal(body.data.milestones.length, 2);
  });

  it("GET /api/v1/campaigns/1/contributors returns indexed contributors", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/1/contributors?page=1&limit=20`
    );

    const body = await response.json() as {
      data: Array<{
        walletAddress: string;
        totalContributedWei: string;
      }>;
      pagination: { total: number };
    };

    assert.equal(response.status, 200);
    assert.ok(body.data.length >= 1);
    assert.ok(
      body.data.some(
        (item) =>
          item.walletAddress.toLowerCase() === contributorWallet.toLowerCase()
      )
    );
    assert.ok(body.pagination.total >= 1);
  });

  it("GET /api/v1/campaigns/1/activity returns indexed events", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/1/activity?page=1&limit=20`
    );

    const body = await response.json() as {
      data: Array<{
        eventName: string;
        transactionHash: string;
        blockNumber: string;
      }>;
      pagination: { total: number };
    };

    assert.equal(response.status, 200);
    assert.ok(body.data.length >= 1);
    assert.ok(
      body.data.some((event) => event.eventName === "MilestoneSubmitted")
    );
    assert.ok(body.data.every((event) => /^\d+$/.test(event.blockNumber)));
    assert.ok(body.pagination.total >= 1);
  });

  it("rejects invalid campaign-list pagination", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns?page=0&limit=20`
    );

    assert.equal(response.status, 400);
  });

  it("returns 404 for contributors of a nonexistent campaign", async () => {
    const response = await fetch(
      `${baseUrl}/api/v1/campaigns/999999999/contributors`
    );

    assert.equal(response.status, 404);
  });
});

describe("HTTP security tests", () => {
  it("sets Helmet security headers", async () => {
    const response = await fetch(`${baseUrl}/health/live`);

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-powered-by"), null);
    assert.ok(response.headers.get("content-security-policy"));
  });

  it("allows the local Next.js frontend origin", async () => {
    const response = await fetch(`${baseUrl}/health/live`, {
      headers: {
        Origin: "http://localhost:3000"
      }
    });

    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "http://localhost:3000"
    );
  });

  it("does not grant CORS access to an unknown origin", async () => {
    const response = await fetch(`${baseUrl}/health/live`, {
      headers: {
        Origin: "https://unknown-example.com"
      }
    });

    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      null
    );
  });

  it("returns JSON for unknown routes", async () => {
    const response = await fetch(`${baseUrl}/unknown-route`);
    const body = await response.json() as { error: string };

    assert.equal(response.status, 404);
    assert.equal(body.error, "Route not found");
  });
});

describe("CORS preflight and rate-limit tests", () => {
  it("allows preflight requests from the local frontend", async () => {
    const response = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "content-type"
      }
    });

    assert.equal(response.status, 204);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "http://localhost:3000"
    );
    assert.match(
      response.headers.get("access-control-allow-methods") ?? "",
      /GET/
    );
  });

  it("does not grant preflight access to an unknown origin", async () => {
    const response = await fetch(`${baseUrl}/api/v1/campaigns`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://unknown-example.com",
        "Access-Control-Request-Method": "GET"
      }
    });

    assert.equal(
      response.headers.get("access-control-allow-origin"),
      null
    );
  });

  it("returns HTTP 429 when the API request limit is exceeded", async () => {
    const configuredLimit = Number(
      process.env.API_RATE_LIMIT_MAX ?? 120
    );

    let limitedResponse: Response | undefined;

    // Use an unknown route so the test does not call the blockchain.
    for (let i = 0; i <= configuredLimit + 5; i++) {
      const response = await fetch(
        `${baseUrl}/api/rate-limit-test`
      );

      if (response.status === 429) {
        limitedResponse = response;
        break;
      }
    }

    assert.ok(
      limitedResponse,
      "Expected the API rate limiter to return HTTP 429"
    );

    const body = await limitedResponse!.json() as {
      error: string;
    };

    assert.equal(limitedResponse!.status, 429);
    assert.equal(
      body.error,
      "Too many requests. Please try again later."
    );
  });
});

describe("Request body validation tests", () => {
  it("rejects JSON bodies larger than 1MB with HTTP 413", async () => {
    const oversizedBody = JSON.stringify({
      data: "x".repeat(1024 * 1024)
    });

    const response = await fetch(`${baseUrl}/api/body-limit-test`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: oversizedBody
    });

    const body = await response.json() as { error: string };

    assert.equal(response.status, 413);
    assert.match(body.error, /Request body too large/i);
  });

  it("rejects malformed JSON with HTTP 400", async () => {
    const response = await fetch(`${baseUrl}/api/body-limit-test`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: '{"broken":'
    });

    const body = await response.json() as { error: string };

    assert.equal(response.status, 400);
    assert.equal(body.error, "Invalid JSON request body.");
  });
});
