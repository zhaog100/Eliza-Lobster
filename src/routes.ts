import express, { Request, Response } from "express";
import {
  getActiveTasks,
  getTaskById,
  getTasksByCategory,
  getTasksByDifficulty
} from "./tasks";
import { sendSol, sendUsdc, validateWallet } from "./solanaPayout";
import { SATPClient, VerifyResult } from "./satp";
import { ApiResponse, Bounty, SATPStatus } from "./types";

const router = express.Router();

// Track bounties (in production, use database)
const bountiesStore = new Map<string, Bounty>();

/**
 * GET /api/tasks - Get all active tasks
 */
router.get("/tasks", (req: Request, res: Response) => {
  try {
    const tasks = getActiveTasks();
    const response: ApiResponse<typeof tasks> = {
      success: true,
      data: tasks,
      timestamp: new Date()
    };
    res.json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

/**
 * GET /api/tasks/:taskId - Get specific task
 */
router.get("/tasks/:taskId", (req: Request, res: Response) => {
  try {
    const { taskId } = req.params;
    const task = getTaskById(taskId);
    
    if (!task) {
      return res.status(404).json({
        success: false,
        error: "Task not found",
        timestamp: new Date()
      });
    }
    
    const response: ApiResponse<typeof task> = {
      success: true,
      data: task,
      timestamp: new Date()
    };
    res.json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

/**
 * GET /api/tasks/category/:category - Get tasks by category
 */
router.get("/tasks/category/:category", (req: Request, res: Response) => {
  try {
    const { category } = req.params;
    const tasks = getTasksByCategory(category);
    
    const response: ApiResponse<typeof tasks> = {
      success: true,
      data: tasks,
      timestamp: new Date()
    };
    res.json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

/**
 * POST /api/bounties/request - Request a task
 */
router.post("/bounties/request", (req: Request, res: Response) => {
  try {
    const { userId, taskId, wallet } = req.body;
    
    // Validation
    if (!userId || !taskId || !wallet) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields: userId, taskId, wallet",
        timestamp: new Date()
      });
    }
    
    if (!validateWallet(wallet)) {
      return res.status(400).json({
        success: false,
        error: "Invalid Solana wallet address",
        timestamp: new Date()
      });
    }
    
    const task = getTaskById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: "Task not found",
        timestamp: new Date()
      });
    }
    
    const bountyId = `${userId}-${taskId}`;
    const bounty: Bounty = {
      taskId,
      userId,
      wallet,
      status: "pending",
      reward: task.reward,
      rewardToken: task.rewardToken,
      submittedAt: new Date()
    };
    
    bountiesStore.set(bountyId, bounty);
    
    const response: ApiResponse<Bounty> = {
      success: true,
      data: bounty,
      timestamp: new Date()
    };
    res.status(201).json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

/**
 * POST /api/bounties/complete - Complete and pay bounty
 */
router.post("/bounties/complete", async (req: Request, res: Response) => {
  try {
    const { userId, taskId, wallet, proofUrl } = req.body;
    
    // Validation
    if (!userId || !taskId || !wallet) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields",
        timestamp: new Date()
      });
    }
    
    const task = getTaskById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: "Task not found",
        timestamp: new Date()
      });
    }
    
    // Process payout based on token type
    let txHash: string;
    try {
      if (task.rewardToken === "SOL") {
        txHash = await sendSol(wallet, task.reward);
      } else {
        txHash = await sendUsdc(wallet, task.reward);
      }
    } catch (payoutError) {
      const err = payoutError as Error;
      return res.status(500).json({
        success: false,
        error: `Payout failed: ${err.message}`,
        timestamp: new Date()
      });
    }
    
    // Update bounty status
    const bountyId = `${userId}-${taskId}`;
    const bounty = bountiesStore.get(bountyId);
    if (bounty) {
      bounty.status = "paid";
      bounty.transactionHash = txHash;
      bounty.completedAt = new Date();
    }
    
    const response: ApiResponse<{ txHash: string; bountyId: string }> = {
      success: true,
      data: { txHash, bountyId },
      timestamp: new Date()
    };
    res.json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

/**
 * GET /api/bounties/:userId - Get user's bounties
 */
router.get("/bounties/:userId", (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const userBounties = Array.from(bountiesStore.values()).filter(
      bounty => bounty.userId === userId
    );
    
    const response: ApiResponse<Bounty[]> = {
      success: true,
      data: userBounties,
      timestamp: new Date()
    };
    res.json(response);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      success: false,
      error: err.message,
      timestamp: new Date()
    });
  }
});

// ── SATP (Solana Agent Trust Protocol) routes ──────────────────────

const satpClient = SATPClient.fromEnv();

/**
 * GET /api/satp/status - Check SATP integration status
 */
router.get("/satp/status", async (_req: Request, res: Response) => {
  if (!satpClient) {
    return res.json({
      success: true,
      data: {
        enabled: false,
        agentVerified: false,
        onChainVerified: false,
        trustScore: null,
        agentWallet: null,
      } satisfies SATPStatus,
      timestamp: new Date(),
    });
  }

  try {
    const profile = await satpClient.getAgentProfile();
    res.json({
      success: true,
      data: {
        enabled: true,
        agentVerified: profile.verified,
        onChainVerified: profile.onChainVerified,
        trustScore: profile.trustScore,
        agentWallet: profile.wallet,
      } satisfies SATPStatus,
      timestamp: new Date(),
    });
  } catch {
    res.json({
      success: true,
      data: {
        enabled: true,
        agentVerified: false,
        onChainVerified: false,
        trustScore: null,
        agentWallet: process.env.SATP_AGENT_WALLET || null,
      } satisfies SATPStatus,
      timestamp: new Date(),
    });
  }
});

/**
 * GET /api/satp/agent/:wallet - Verify any agent's identity (for bounty hunters)
 */
router.get("/satp/agent/:wallet", async (req: Request, res: Response) => {
  if (!satpClient) {
    return res.status(503).json({
      success: false,
      error: "SATP integration not configured",
      timestamp: new Date(),
    });
  }
  const { wallet } = req.params;
  const result: VerifyResult = await satpClient.verifyAgent(wallet);
  res.json({ success: true, data: result, timestamp: new Date() });
});

/**
 * GET /api/satp/payments - Agent's on-chain payment history
 */
router.get("/satp/payments", async (req: Request, res: Response) => {
  if (!satpClient) {
    return res.status(503).json({
      success: false,
      error: "SATP integration not configured",
      timestamp: new Date(),
    });
  }
  const limit = parseInt(req.query.limit as string) || 20;
  const payments = await satpClient.getPaymentHistory(limit);
  res.json({ success: true, data: payments, timestamp: new Date() });
});

/**
 * GET /api/satp/worker/:wallet - Check worker reputation
 */
router.get("/satp/worker/:wallet", async (req: Request, res: Response) => {
  if (!satpClient) {
    return res.status(503).json({
      success: false,
      error: "SATP integration not configured",
      timestamp: new Date(),
    });
  }
  const { wallet } = req.params;
  const reputation = await satpClient.checkWorkerReputation(wallet);
  res.json({ success: true, data: reputation, timestamp: new Date() });
});

// Export satpClient so index.ts can log the status at startup
export { satpClient };

export default router;