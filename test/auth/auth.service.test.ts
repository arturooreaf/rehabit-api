jest.mock("../../src/modules/auth/infra/repositories/user.repository");
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import bcrypt from "bcrypt";
import * as authService from "../../src/modules/auth/auth.service";
import { logger } from "../../src/common/logger";
import { aUser } from "../builders";
import {
  aUserWithPassword,
  givenNewSessionsAreSaved,
  givenUsers,
  PASSWORD,
  SESSION_ID,
  sessions,
  users,
} from "./helpers";

// A unit test of the service alone: no HTTP, no Express, no database.
// Only the repository is fake (a mock).

describe("authService.register", () => {
  it("answers email_taken and saves nothing when the email exists", async () => {
    givenUsers(aUser({ email: "laura.fisio@example.com" }));

    const result = await authService.register({
      email: "laura.fisio@example.com",
      password: PASSWORD,
      name: "Laura Gómez",
    });

    expect(result).toEqual({ outcome: "email_taken" });
    expect(users.create).not.toHaveBeenCalled();
  });

  it("answers the new user without its password hash", async () => {
    givenUsers();
    users.create.mockImplementation(async (data) => ({ id: 3, ...data }));

    const result = await authService.register({
      email: "new@example.com",
      password: PASSWORD,
      name: "Pablo Torres",
    });

    expect(result).toEqual({
      outcome: "registered",
      user: { id: 3, email: "new@example.com", name: "Pablo Torres" },
    });
  });
});

describe("authService.register when another request registers the email first", () => {
  const newUser = {
    email: "laura.fisio@example.com",
    password: PASSWORD,
    name: "Laura Gómez",
  };

  it("answers email_taken when the INSERT hits the unique index", async () => {
    givenUsers();
    users.create.mockRejectedValue(
      Object.assign(new Error("duplicate key value"), { code: "23505" }),
    );

    await expect(authService.register(newUser)).resolves.toEqual({
      outcome: "email_taken",
    });
  });

  it("still throws any other database error", async () => {
    givenUsers();
    const connectionLost = Object.assign(new Error("connection terminated"), {
      code: "57P01",
    });
    users.create.mockRejectedValue(connectionLost);

    await expect(authService.register(newUser)).rejects.toBe(connectionLost);
  });
});

describe("authService.login", () => {
  it("answers invalid_credentials for an unknown email", async () => {
    givenUsers();

    const result = await authService.login({
      email: "nobody@example.com",
      password: PASSWORD,
    });

    expect(result).toEqual({ outcome: "invalid_credentials" });
    expect(sessions.create).not.toHaveBeenCalled();
  });

  describe("for an unknown email", () => {
    afterEach(() => jest.restoreAllMocks());

    it("still runs a full-cost bcrypt compare for an unknown email, so timing does not reveal it", async () => {
      givenUsers();
      const compare = jest.spyOn(bcrypt, "compare");

      await authService.login({
        email: "nobody@example.com",
        password: PASSWORD,
      });

      expect(compare).toHaveBeenCalledTimes(1);
      const [password, hash] = compare.mock.calls[0] ?? [];
      expect(password).toBe(PASSWORD);
      // Same cost as the hashes register stores ($2b$10$...).
      expect(bcrypt.getRounds(hash ?? "")).toBe(10);
    });

    it("compares against the same dummy hash for every unknown email", async () => {
      givenUsers();
      const compare = jest.spyOn(bcrypt, "compare");

      await authService.login({ email: "one@example.com", password: "a" });
      await authService.login({ email: "two@example.com", password: "b" });

      expect(compare.mock.calls[0]?.[1]).toBe(compare.mock.calls[1]?.[1]);
    });
  });

  it("answers invalid_credentials for a wrong password", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email: "a@example.com" }));

    const result = await authService.login({
      email: "a@example.com",
      password: "wrong",
    });

    expect(result).toEqual({ outcome: "invalid_credentials" });
  });

  it("answers a token, a refresh token and the public user for the right password", async () => {
    givenNewSessionsAreSaved();
    givenUsers(
      await aUserWithPassword(PASSWORD, { id: 4, email: "a@example.com" }),
    );

    const result = await authService.login({
      email: "a@example.com",
      password: PASSWORD,
    });

    expect(result).toEqual({
      outcome: "logged_in",
      token: expect.any(String),
      refreshToken: expect.stringMatching(new RegExp(`^${SESSION_ID}\\.`)),
      sessionExpiresAt: sessions.create.mock.calls[0]?.[0].expiresAt,
      user: { id: 4, email: "a@example.com", name: "Laura Gómez" },
    });
  });
});

describe("the auth logs", () => {
  const email = "laura.fisio@example.com";

  function loggedText(): string {
    const calls = [
      ...jest.mocked(logger.warn).mock.calls,
      ...jest.mocked(logger.info).mock.calls,
    ];
    return JSON.stringify(calls).toLowerCase();
  }

  beforeEach(() => {
    jest.spyOn(logger, "warn").mockImplementation(() => {});
    jest.spyOn(logger, "info").mockImplementation(() => {});
  });

  it("do not contain the email of a login for an unknown account", async () => {
    givenUsers();

    await authService.login({ email, password: PASSWORD });

    expect(logger.warn).toHaveBeenCalled();
    expect(loggedText()).not.toContain(email);
  });

  it("log the userId, not the email, when the email is already registered", async () => {
    givenUsers(aUser({ id: 12, email }));

    await authService.register({ email, password: PASSWORD, name: "Laura" });

    expect(logger.warn).toHaveBeenCalledWith(
      { userId: 12 },
      expect.any(String),
    );
    expect(loggedText()).not.toContain(email);
  });

  it("do not contain the email when two registrations race", async () => {
    givenUsers();
    users.create.mockRejectedValue(
      Object.assign(new Error("duplicate key"), { code: "23505" }),
    );

    await authService.register({ email, password: PASSWORD, name: "Laura" });

    expect(logger.warn).toHaveBeenCalled();
    expect(loggedText()).not.toContain(email);
  });
});
