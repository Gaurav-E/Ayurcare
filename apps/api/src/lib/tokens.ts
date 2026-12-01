import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { config } from "../config.js";
import { prisma } from "../db.js";

export interface AccessPayload {
  sub: number;
  role: Role;
  email: string;
}

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign(payload, config.JWT_ACCESS_SECRET, {
    expiresIn: config.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as unknown as AccessPayload;
  return { sub: Number(decoded.sub), role: decoded.role, email: decoded.email };
}

export const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

/** Opaque refresh token; only its hash is stored so a DB leak can't be replayed. */
export async function issueRefreshToken(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_DAYS * 86_400_000);
  await prisma.refreshToken.create({ data: { userId, tokenHash: sha256(token), expiresAt } });
  return { token, expiresAt };
}

/** Rotate: the presented token is revoked and a new one issued. Reuse of a revoked token revokes all. */
export async function rotateRefreshToken(token: string) {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!record) return null;
  if (record.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return null;
  }
  if (record.expiresAt < new Date() || !record.user.isActive) return null;
  await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
  const next = await issueRefreshToken(record.userId);
  return { user: record.user, ...next };
}

export async function revokeRefreshToken(token: string) {
  await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
}
