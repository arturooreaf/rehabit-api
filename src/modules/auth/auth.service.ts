import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import * as userRepository from "./infra/repositories/user.repository";
import * as sessionRepository from "./infra/repositories/session.repository";
import {
  buildRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshSecretMatches,
} from "./refresh-token";
import { REFRESH_TOKEN_TTL_DAYS } from "./refresh-cookie";
import { logger } from "../../common/logger";
import {
  LoginInput,
  LoginResult,
  RefreshResult,
  RegisterResult,
  RegisterUserInput,
  User,
} from "./types/user.types";

import { JWT_SECRET } from "../../common/config/env";

export async function register(
  data: RegisterUserInput,
): Promise<RegisterResult> {
  const userExisting = await userRepository.findByEmail(data.email);
  if (userExisting) {
    logger.warn(
      { email: data.email },
      "Registration rejected: email already exists",
    );
    return { outcome: "email_taken" };
  }

  const password_hash = await bcrypt.hash(data.password, 10);

  let newUser: User;
  try {
    newUser = await userRepository.create({
      email: data.email,
      password_hash,
      name: data.name,
    });
  } catch (error) {
    // Two registrations of the same email can both pass findByEmail; the
    // unique index lets only one INSERT through.
    if (isUniqueViolation(error)) {
      logger.warn(
        { email: data.email },
        "Registration rejected: email registered concurrently",
      );
      return { outcome: "email_taken" };
    }
    throw error;
  }

  logger.info({ userId: newUser.id }, "User registered");

  return {
    outcome: "registered",
    user: { id: newUser.id, email: newUser.email, name: newUser.name },
  };
}

export async function login(data: LoginInput): Promise<LoginResult> {
  const user = await userRepository.findByEmail(data.email);
  if (!user) {
    logger.warn({ email: data.email }, "Login failed: email does not exist");
    return { outcome: "invalid_credentials" };
  }

  const passwordMatches = await bcrypt.compare(
    data.password,
    user.password_hash,
  );
  if (!passwordMatches) {
    logger.warn({ userId: user.id }, "Login failed: wrong password");
    return { outcome: "invalid_credentials" };
  }

  const refreshSecret = generateRefreshSecret();
  const session = await sessionRepository.create({
    userId: user.id,
    refreshTokenHash: hashRefreshSecret(refreshSecret),
    expiresAt: refreshTokenExpiry(),
  });

  logger.info({ userId: user.id, sessionId: session.id }, "Login successful");

  return {
    outcome: "logged_in",
    token: signAccessToken(user.id, session.id),
    refreshToken: buildRefreshToken(session.id, refreshSecret),
    user: { id: user.id, email: user.email, name: user.name },
  };
}

export async function refresh(
  refreshToken: string | undefined,
): Promise<RefreshResult> {
  const parsed = refreshToken ? parseRefreshToken(refreshToken) : undefined;
  if (!parsed) {
    return { outcome: "invalid" };
  }

  const session = await sessionRepository.findById(parsed.sessionId);
  const isUsable =
    session && !session.revokedAt && session.expiresAt > new Date();
  if (!isUsable) {
    logger.info(
      { sessionId: parsed.sessionId },
      "Refresh refused: session ended",
    );
    return { outcome: "invalid" };
  }

  if (!refreshSecretMatches(parsed.secret, session.refreshTokenHash)) {
    await sessionRepository.revoke(session.id);
    logger.warn(
      { sessionId: session.id, userId: session.userId },
      "Refresh token reused: session revoked",
    );
    return { outcome: "invalid" };
  }

  const newSecret = generateRefreshSecret();
  const rotated = await sessionRepository.rotate(
    session.id,
    session.refreshTokenHash,
    hashRefreshSecret(newSecret),
  );
  if (!rotated) {
    return { outcome: "invalid" };
  }

  return {
    outcome: "refreshed",
    token: signAccessToken(session.userId, session.id),
    refreshToken: buildRefreshToken(session.id, newSecret),
  };
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  const parsed = refreshToken ? parseRefreshToken(refreshToken) : undefined;
  if (!parsed) {
    return;
  }

  const session = await sessionRepository.findById(parsed.sessionId);
  if (
    session &&
    refreshSecretMatches(parsed.secret, session.refreshTokenHash)
  ) {
    await sessionRepository.revoke(session.id);
    logger.info({ sessionId: session.id, userId: session.userId }, "Logout");
  }
}

function signAccessToken(userId: number, sessionId: string): string {
  return jwt.sign({ userId, sessionId }, JWT_SECRET, { expiresIn: "15m" });
}

function refreshTokenExpiry(): Date {
  const dayInMs = 24 * 60 * 60 * 1000;
  return new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * dayInMs);
}

function isUniqueViolation(error: unknown): boolean {
  const uniqueViolationCode = "23505";
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === uniqueViolationCode
  );
}
