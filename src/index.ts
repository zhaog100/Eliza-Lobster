import express, { Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import { SATPClient } from "./satp";
import router from "./routes";

dotenv.config();

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get("/health", (req: Request, res: Response) => {
  res.json({
    status: "healthy",
    service: "eliza-lobster",
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use("/api", router);

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(`[ERROR] ${err.message}`, err.stack);
  res.status(500).json({
    success: false,
    error: "Internal server error",
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found",
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🦞 Eliza Lobster running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Health check: http://localhost:${PORT}/health`);

  const satp = SATPClient.fromEnv();
  if (satp) {
    console.log(`🔗 SATP integration enabled (wallet: ${process.env.SATP_AGENT_WALLET?.slice(0, 8)}...)`);
  } else {
    console.log(`⚠️  SATP integration disabled — set SATP_AGENT_WALLET to enable`);
  }
});