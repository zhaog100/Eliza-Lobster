import { SATPClient, AgentProfile, VerifyResult } from "../src/satp";

// ── Mock setup ────────────────────────────────────────────────────────

const mockProfile: AgentProfile = {
  wallet: "AgentWallet1111111111111111111111111111111",
  name: "Eliza Lobster",
  bio: "Bounty assigning agent",
  verified: true,
  onChainVerified: true,
  trustScore: 78,
  totalBountiesPaid: 42,
  totalPaidAmount: 1250,
};

function createClient(): SATPClient {
  // Access private constructor via Object as any trick
  return new (SATPClient as any)({
    apiUrl: "https://agentfolio.bot/api",
    agentWallet: mockProfile.wallet,
    apiKey: "test-key",
  }) as SATPClient;
}

// ── fromEnv ───────────────────────────────────────────────────────────

describe("SATPClient.fromEnv", () => {
  const orig = process.env;

  afterEach(() => {
    process.env = orig;
  });

  it("returns null when SATP_AGENT_WALLET is not set", () => {
    delete process.env.SATP_AGENT_WALLET;
    expect(SATPClient.fromEnv()).toBeNull();
  });

  it("returns a client when SATP_AGENT_WALLET is set", () => {
    process.env.SATP_AGENT_WALLET = mockProfile.wallet;
    const client = SATPClient.fromEnv();
    expect(client).not.toBeNull();
  });
});

// ── verifyAgent ───────────────────────────────────────────────────────

describe("SATPClient.verifyAgent", () => {
  it("returns verification result for a known agent", async () => {
    const client = createClient();
    // Mock the http get method
    const httpMock = {
      get: jest.fn().mockResolvedValue({ data: mockProfile }),
      post: jest.fn(),
    };
    (client as any).http = httpMock;

    const result: VerifyResult = await client.verifyAgent(mockProfile.wallet);

    expect(result.success).toBe(true);
    expect(result.trustScore).toBe(78);
    expect(result.verified).toBe(true);
    expect(result.onChainVerified).toBe(true);
  });

  it("returns failure for unknown agent", async () => {
    const client = createClient();
    const httpMock = {
      get: jest.fn().mockRejectedValue(new Error("Not found")),
      post: jest.fn(),
    };
    (client as any).http = httpMock;

    const result = await client.verifyAgent("unknown");

    expect(result.success).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.warning).toBeDefined();
  });
});

// ── checkWorkerReputation ─────────────────────────────────────────────

describe("SATPClient.checkWorkerReputation", () => {
  it("returns reputation for a known worker", async () => {
    const client = createClient();
    const workerRep = {
      wallet: "WorkerWallet11111111111111111111111111",
      trustScore: 65,
      bountiesCompleted: 10,
      onTimeRate: 0.9,
      verified: true,
    };
    const httpMock = {
      get: jest.fn().mockResolvedValue({ data: workerRep }),
      post: jest.fn(),
    };
    (client as any).http = httpMock;

    const result = await client.checkWorkerReputation(workerRep.wallet);
    expect(result).not.toBeNull();
    expect(result!.trustScore).toBe(65);
  });

  it("returns null for unknown worker", async () => {
    const client = createClient();
    const httpMock = {
      get: jest.fn().mockRejectedValue(new Error("Not found")),
      post: jest.fn(),
    };
    (client as any).http = httpMock;

    const result = await client.checkWorkerReputation("unknown");
    expect(result).toBeNull();
  });
});
