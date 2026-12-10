import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateRefreshSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function refreshSecretMatches(
  secret: string,
  storedHash: string,
): boolean {
  const presented = Buffer.from(hashRefreshSecret(secret), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return (
    presented.length === stored.length && timingSafeEqual(presented, stored)
  );
}

export function buildRefreshToken(sessionId: string, secret: string): string {
  return `${sessionId}.${secret}`;
}

export function parseRefreshToken(
  refreshToken: string,
): { sessionId: string; secret: string } | undefined {
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const parts = refreshToken.split(".");
  const sessionId = parts[0];
  const secret = parts[1];
  if (
    parts.length !== 2 ||
    !sessionId ||
    !secret ||
    !uuidPattern.test(sessionId)
  ) {
    return undefined;
  }
  return { sessionId, secret };
}
