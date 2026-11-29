import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  compareBranchesWithGemini,
  GeminiServiceError,
  getCloudGeminiReadiness,
  simulateBranchWithGemini,
} from "./src/services/geminiService.ts";
import type { DecisionBranch, SimulationRequestPayload } from "./src/types/decision.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === "production";

function isValidSimulationPayload(body: unknown): body is SimulationRequestPayload {
  if (!body || typeof body !== "object") return false;
  const obj = body as Record<string, unknown>;
  return (
    typeof obj.rootTitle === "string" &&
    typeof obj.sanitizedScenario === "string" &&
    typeof obj.sanitizedParentSummary === "string" &&
    typeof obj.branchName === "string" &&
    typeof obj.sanitizedHypothesis === "string" &&
    Boolean(obj.constraints && typeof obj.constraints === "object")
  );
}

function toNormalizedOrigin(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed === "MY_APP_URL") return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function buildAllowedCorsOrigins(): Set<string> {
  const allowed = new Set<string>([
    "https://moreroad.web.app",
    "https://moreroad.firebaseapp.com",
  ]);

  const appOrigin = toNormalizedOrigin(process.env.APP_URL);
  if (appOrigin) {
    allowed.add(appOrigin);
  }

  const extra = process.env.ALLOWED_ORIGINS?.split(",") ?? [];
  for (const candidate of extra) {
    const origin = toNormalizedOrigin(candidate);
    if (origin) {
      allowed.add(origin);
    }
  }

  return allowed;
}

function isOriginAllowed(originHeader: string, allowlist: Set<string>): boolean {
  if (allowlist.has(originHeader)) {
    return true;
  }
  try {
    const parsed = new URL(originHeader);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  const corsAllowlist = buildAllowedCorsOrigins();

  app.use("/api", (req: Request, res: Response, next) => {
    const requestOrigin = req.headers.origin;
    if (typeof requestOrigin === "string" && isOriginAllowed(requestOrigin, corsAllowlist)) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
    }

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use(express.json({ limit: "256kb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    const readiness = getCloudGeminiReadiness();
    res.json({
      ok: true,
      cloudGeminiConfigured: readiness.supported,
      cloudGemini: readiness,
    });
  });

  app.post("/api/simulate", async (req: Request, res: Response) => {
    if (!isValidSimulationPayload(req.body)) {
      res.status(400).json({
        error: "Invalid simulation payload. Required sanitized fields and constraints missing.",
        code: "INVALID_PAYLOAD",
      });
      return;
    }

    try {
      const result = await simulateBranchWithGemini(req.body);
      res.json({
        ...result.output,
        executionMode: "cloud-gemini",
        modelName: result.modelName,
        latencyMs: result.latencyMs,
      });
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      const message = error instanceof Error ? error.message : "Unexpected simulation error";
      res.status(500).json({ error: message, code: "INTERNAL_ERROR" });
    }
  });

  app.post("/api/compare", async (req: Request, res: Response) => {
    const body = req.body as {
      rootTitle?: unknown;
      sanitizedScenario?: unknown;
      branchA?: unknown;
      branchB?: unknown;
    };

    if (
      typeof body?.rootTitle !== "string" ||
      typeof body?.sanitizedScenario !== "string" ||
      !body.branchA ||
      !body.branchB
    ) {
      res.status(400).json({
        error: "Invalid comparison request. Provide rootTitle, sanitizedScenario, branchA, and branchB.",
        code: "INVALID_PAYLOAD",
      });
      return;
    }

    try {
      const synthesis = await compareBranchesWithGemini({
        rootTitle: body.rootTitle,
        sanitizedScenario: body.sanitizedScenario,
        branchA: body.branchA as DecisionBranch,
        branchB: body.branchB as DecisionBranch,
      });
      res.json(synthesis);
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      const message = error instanceof Error ? error.message : "Unexpected comparison error";
      res.status(500).json({ error: message, code: "INTERNAL_ERROR" });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MoreRoad server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start MoreRoad server:", err);
  process.exit(1);
});
