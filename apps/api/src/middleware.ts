import type { Request, Response, NextFunction } from "express";
import { verifyAccess } from "./security.js";
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required" });
  try { req.auth = verifyAccess(header.slice(7)); next(); }
  catch { return res.status(401).json({ error: "Invalid or expired access token" }); }
}
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) return res.status(403).json({ error: "Insufficient permission" });
    next();
  };
}
export function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => { Promise.resolve(fn(req, res)).catch(next); };
}
