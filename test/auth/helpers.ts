import bcrypt from "bcrypt";
import * as userRepository from "../../src/modules/auth/infra/repositories/user.repository";
import * as sessionRepository from "../../src/modules/auth/infra/repositories/session.repository";
import { hashRefreshSecret } from "../../src/modules/auth/refresh-token";
import type { Session } from "../../src/modules/auth/types/session.types";
import { aUser } from "../builders";
import type { User } from "../../src/modules/auth/types/user.types";

// The user repository, mocked. Every test file that uses it must call
//   jest.mock("../../src/modules/auth/infra/repositories/user.repository");
export const users = jest.mocked(userRepository);

// An invented password, only for tests.
export const PASSWORD = "Physio-Test-2026!";

// A user whose passwordHash really is the bcrypt hash of PASSWORD.
// Cost 4 instead of 10 so the tests stay fast; bcrypt.compare reads the
// cost from the hash itself.
export async function aUserWithPassword(
  password: string = PASSWORD,
  overrides: Partial<User> = {},
): Promise<User> {
  return aUser({ passwordHash: await bcrypt.hash(password, 4), ...overrides });
}

// The repository finds this user by email, and nobody else.
export function givenUsers(...known: User[]): void {
  users.findByEmail.mockImplementation(async (email) =>
    known.find((user) => user.email === email),
  );
}

export const sessions = jest.mocked(sessionRepository);

export const SESSION_ID = "11111111-1111-4111-8111-111111111111";

export function aSession(overrides: Partial<Session> = {}): Session {
  return {
    id: SESSION_ID,
    userId: 7,
    refreshTokenHash: hashRefreshSecret("the-current-secret"),
    previousRefreshTokenHash: null,
    rotatedAt: null,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    revokedAt: null,
    lastUsedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

export function givenNewSessionsAreSaved(): void {
  sessions.create.mockImplementation(async (newSession) =>
    aSession(newSession),
  );
}
