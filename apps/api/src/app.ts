import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import { router } from "./routes.js";

export const app = express();
const origins = (process.env.CORS_ORIGINS ?? "http://localhost:5173").split(",").map(s => s.trim());
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: (origin, callback) => {
  if (!origin || origins.includes(origin)) return callback(null, true);
  return callback(new Error("Origin not allowed by CORS"));
}, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/v1", rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: "draft-7", legacyHeaders: false }));
app.use("/api/v1", router);
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof ZodError) return res.status(400).json({ error: "Validation failed", details: err.issues });
  const status = Number(err.status) || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Internal server error" : err.message });
});
