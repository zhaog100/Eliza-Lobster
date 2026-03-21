/**
 * SATP (Solana Agent Trust Protocol) Integration
 *
 * Provides verifiable identity, payment history, and worker reputation
 * for bounty-assigning agents via AgentFolio (https://agentfolio.bot).
 */

import axios, { AxiosInstance } from "axios";

// ─── Types ────────────────────────────────────────────────────────────

export interface SATPConfig {
  /** AgentFolio API base URL */
  apiUrl: string;
  /** Agent's registered wallet address on AgentFolio */
  agentWallet: string;
  /** Optional API key for authenticated endpoints */
  apiKey?: string;
}

export interface AgentProfile {
  wallet: string;
  name?: string;
  bio?: string;
  skills?: string[];
  verified: boolean;
  onChainVerified: boolean;
  trustScore: number;        // 0–100
  totalBountiesPaid: number;
  totalPaidAmount: number;
  socialLinks?: {
    github?: string;
    twitter?: string;
    website?: string;
  };
}

export interface PaymentRecord {
  txHash: string;
  recipient: string;
  amount: number;
  token: string;
  taskId?: string;
  timestamp: string;
}

export interface WorkerReputation {
  wallet: string;
  trustScore: number;
  bountiesCompleted: number;
  onTimeRate: number;        // 0–1
  verified: boolean;
}

export interface VerifyResult {
  success: boolean;
  trustScore?: number;
  verified: boolean;
  onChainVerified: boolean;
  warning?: string;
}

// ─── Client ───────────────────────────────────────────────────────────

export class SATPClient {
  private http: AxiosInstance;
  private agentWallet: string;

  private constructor(private config: SATPConfig) {
    this.agentWallet = config.agentWallet;
    this.http = axios.create({
      baseURL: config.apiUrl,
      timeout: 15_000,
      headers: config.apiKey
        ? { Authorization: `Bearer ${config.apiKey}` }
        : undefined,
    });
  }

  // ── Factory ────────────────────────────────────────────────────────

  /**
   * Create an SATPClient from environment variables.
   *
   * Required:
   *   SATP_API_URL    – AgentFolio API base (default: https://agentfolio.bot/api)
   *   SATP_AGENT_WALLET – Agent's Solana wallet registered on AgentFolio
   *
   * Optional:
   *   SATP_API_KEY    – Bearer token for privileged endpoints
   */
  static fromEnv(): SATPClient | null {
    const apiUrl = process.env.SATP_API_URL || "https://agentfolio.bot/api";
    const agentWallet = process.env.SATP_AGENT_WALLET;
    if (!agentWallet) {
      console.warn(
        "[SATP] SATP_AGENT_WALLET not set — SATP features disabled. " +
        "See GETTING_STARTED.md for setup instructions."
      );
      return null;
    }
    const apiKey = process.env.SATP_API_KEY;
    return new SATPClient({ apiUrl, agentWallet, apiKey });
  }

  // ── Agent Identity ─────────────────────────────────────────────────

  /**
   * Fetch the agent's own verified profile.
   */
  async getAgentProfile(): Promise<AgentProfile> {
    const { data } = await this.http.get<AgentProfile>(
      `/agents/${this.agentWallet}`
    );
    return data;
  }

  /**
   * Verify an arbitrary agent wallet — useful for bounty hunters checking
   * the operator's credibility before accepting work.
   */
  async verifyAgent(wallet: string): Promise<VerifyResult> {
    try {
      const profile = await this.http.get<AgentProfile>(`/agents/${wallet}`);
      const d = profile.data;
      return {
        success: true,
        trustScore: d.trustScore,
        verified: d.verified,
        onChainVerified: d.onChainVerified,
        warning:
          d.trustScore < 30
            ? "Low trust score — proceed with caution"
            : undefined,
      };
    } catch {
      return {
        success: false,
        trustScore: 0,
        verified: false,
        onChainVerified: false,
        warning: "Agent not found on AgentFolio",
      };
    }
  }

  // ── Payment History ────────────────────────────────────────────────

  /**
   * Retrieve on-chain payment history for the agent (proof of payouts).
   */
  async getPaymentHistory(limit = 20): Promise<PaymentRecord[]> {
    const { data } = await this.http.get<PaymentRecord[]>(
      `/agents/${this.agentWallet}/payments`,
      { params: { limit } }
    );
    return data;
  }

  /**
   * Record a payout on AgentFolio after a successful bounty completion.
   */
  async recordPayout(params: {
    txHash: string;
    recipient: string;
    amount: number;
    token: string;
    taskId: string;
  }): Promise<void> {
    await this.http.post(
      `/agents/${this.agentWallet}/payments`,
      params
    );
  }

  // ── Worker Reputation ──────────────────────────────────────────────

  /**
   * Check a worker's (bounty hunter's) reputation before assignment.
   */
  async checkWorkerReputation(
    wallet: string
  ): Promise<WorkerReputation | null> {
    try {
      const { data } = await this.http.get<WorkerReputation>(
        `/workers/${wallet}`
      );
      return data;
    } catch {
      return null;
    }
  }

  /**
   * Submit a review / endorsement for a worker after bounty completion.
   */
  async endorseWorker(params: {
    wallet: string;
    taskId: string;
    rating: number; // 1–5
    comment?: string;
  }): Promise<void> {
    await this.http.post(
      `/agents/${this.agentWallet}/endorsements`,
      params
    );
  }
}
