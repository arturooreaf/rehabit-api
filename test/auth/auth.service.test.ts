jest.mock("../../src/modules/auth/infra/repositories/user.repository");
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import * as authService from "../../src/modules/auth/auth.service";
import { logger } from "../../src/common/logger";
import { aUser } from "../builders";
import {
  aUserWithPassword,
  givenNewSessionsAreSaved,
  givenUsers,
  PASSWORD,
  SESSION_ID,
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
  it("answers invalid_credentials for an unknown email without checking any password", async () => {
    givenUsers();

    const result = await authService.login({
      email: "nobody@example.com",
      password: PASSWORD,
    });

    expect(result).toEqual({ outcome: "invalid_credentials" });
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
