import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import type { AuthUser } from "./types.js";

const accessSecret = process.env.JWT_ACCESS_SECRET ?? "";
const refreshSecret = process.env.JWT_REFRESH_SECRET ?? "";
if (accessSecret.length < 32 || refreshSecret.length < 32) {
  if (process.env.NODE_ENV === "production") throw new Error("JWT secrets must each be at least 32 characters");
}
export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
export const newRefreshToken = () => crypto.randomBytes(48).toString("hex");
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
export const signAccess = (user: AuthUser) => jwt.sign(user, accessSecret || "dev-access-secret-change-me-000000000000", { expiresIn: (process.env.ACCESS_TOKEN_TTL ?? "15m") as jwt.SignOptions["expiresIn"] });
export const verifyAccess = (token: string) => jwt.verify(token, accessSecret || "dev-access-secret-change-me-000000000000") as AuthUser;
export const signRefresh = (user: AuthUser) => jwt.sign(user, refreshSecret || "dev-refresh-secret-change-me-000000000000", { expiresIn: `${Number(process.env.REFRESH_TOKEN_DAYS ?? 30)}d` });
export const verifyRefresh = (token: string) => jwt.verify(token, refreshSecret || "dev-refresh-secret-change-me-000000000000") as AuthUser & { tokenHash: string };
