import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import * as userRepository from "./infra/repositories/user.repository";
import * as sessionRepository from "./infra/repositories/session.repository";
import type { Session } from "./types/session.types";
import {
  buildRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshSecretMatches,
} from "./refresh-token";
import { logger } from "../../common/logger";
import {
  LoginInput,
  LoginResult,
  RefreshResult,
  RegisterResult,
  RegisterUserInput,
  User,
  UserView,
} from "./types/user.types";

import { env } from "../../common/config/env";

export async function register(
  input: RegisterUserInput,
): Promise<RegisterResult> {
  const existingUser = await userRepository.findByEmail(input.email);
  if (existingUser) {
    // The userId is enough to investigate; an email in the logs is personal
    // data that outlives the account.
    logger.warn(
      { userId: existingUser.id },
      "Registration rejected: email already exists",
    );
    return { outcome: "email_taken" };
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  let newUser: User;
  try {
    newUser = await userRepository.create({
      email: input.email,
      passwordHash,
      name: input.name,
    });
  } catch (error) {
    // Two registrations of the same email can both pass findByEmail; the
    // unique index lets only one INSERT through.
    if (isUniqueViolation(error)) {
      logger.warn("Registration rejected: email registered concurrently");
      return { outcome: "email_taken" };
    }
    throw error;
  }

  logger.info({ userId: newUser.id }, "User registered");

  return {
    outcome: "registered",
    user: toUserView(newUser),
  };
}

export async function login(input: LoginInput): Promise<LoginResult> {
  // Hash of a random string nobody kept, with the same cost as register.
  // Without it an unknown email answers ~100 ms faster than a wrong
  // password, and the response time would reveal which emails have accounts.
  const dummyPasswordHash =
    "$2b$10$.xNntGLY0UUprZCI9lt4v.bth010Tk05RJSJvxpx8cyh5hvG4FqhO";

  const user = await userRepository.findByEmail(input.email);
  if (!user) {
    await bcrypt.compare(input.password, dummyPasswordHash);
    logger.warn("Login failed: email does not exist");
    return { outcome: "invalid_credentials" };
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash,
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
    sessionExpiresAt: session.expiresAt,
    user: toUserView(user),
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
  if (!session || !isUsable(session)) {
    logger.info(
      { sessionId: parsed.sessionId },
      "Refresh refused: session ended",
    );
    return { outcome: "invalid" };
  }

  if (refreshSecretMatches(parsed.secret, session.refreshTokenHash)) {
    const newSecret = generateRefreshSecret();
    const rotated = await sessionRepository.rotate(
      session.id,
      session.refreshTokenHash,
      hashRefreshSecret(newSecret),
    );
    if (rotated) {
      return {
        outcome: "refreshed",
        token: signAccessToken(session.userId, session.id),
        refreshToken: buildRefreshToken(session.id, newSecret),
        sessionExpiresAt: rotated.expiresAt,
      };
    }

    const rotatedByOtherRequest = await sessionRepository.findById(session.id);
    if (
      rotatedByOtherRequest &&
      isUsable(rotatedByOtherRequest) &&
      isPreviousSecretWithinGrace(rotatedByOtherRequest, parsed.secret)
    ) {
      return refreshedWithinGrace(rotatedByOtherRequest);
    }
    return { outcome: "invalid" };
  }

  if (isPreviousSecretWithinGrace(session, parsed.secret)) {
    return refreshedWithinGrace(session);
  }

  await sessionRepository.revoke(session.id);
  logger.warn(
    { sessionId: session.id, userId: session.userId },
    "Refresh token reused: session revoked",
  );
  return { outcome: "invalid" };
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  const parsed = refreshToken ? parseRefreshToken(refreshToken) : undefined;
  if (!parsed) {
    return;
  }

  const session = await sessionRepository.findById(parsed.sessionId);
  if (
    session &&
    (refreshSecretMatches(parsed.secret, session.refreshTokenHash) ||
      isPreviousSecretWithinGrace(session, parsed.secret))
  ) {
    await sessionRepository.revoke(session.id);
    logger.info({ sessionId: session.id, userId: session.userId }, "Logout");
  }
}

function isUsable(session: Session): boolean {
  return !session.revokedAt && session.expiresAt > new Date();
}

function isPreviousSecretWithinGrace(
  session: Session,
  secret: string,
): boolean {
  const rotationGraceMs = 30 * 1000;
  return (
    session.previousRefreshTokenHash !== null &&
    session.rotatedAt !== null &&
    Date.now() - session.rotatedAt.getTime() < rotationGraceMs &&
    refreshSecretMatches(secret, session.previousRefreshTokenHash)
  );
}

function refreshedWithinGrace(session: Session): RefreshResult {
  logger.info(
    { sessionId: session.id, userId: session.userId },
    "Refresh with the previous token within the grace window",
  );
  return {
    outcome: "refreshed_within_grace",
    token: signAccessToken(session.userId, session.id),
  };
}

// Only what the client may see: the password hash never leaves the service.
function toUserView(user: User): UserView {
  return { id: user.id, email: user.email, name: user.name };
}

function signAccessToken(userId: number, sessionId: string): string {
  return jwt.sign({ userId, sessionId }, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m",
  });
}

function refreshTokenExpiry(): Date {
  const refreshTokenTtlDays = 7;
  const dayInMs = 24 * 60 * 60 * 1000;
  return new Date(Date.now() + refreshTokenTtlDays * dayInMs);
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
