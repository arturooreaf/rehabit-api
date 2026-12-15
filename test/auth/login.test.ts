jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/auth/infra/repositories/user.repository");
jest.mock("../../src/modules/auth/infra/repositories/session.repository");
jest.mock("../../src/modules/patients/infra/repositories/patient.repository");

import jwt from "jsonwebtoken";
import { env } from "../../src/common/config/env";
import { api, bearer, invalidInputAt } from "../helpers";
import { patients } from "../patients/helpers";
import { hashRefreshSecret } from "../../src/modules/auth/refresh-token";
import {
  aUserWithPassword,
  givenNewSessionsAreSaved,
  givenUsers,
  PASSWORD,
  SESSION_ID,
  sessions,
  users,
} from "./helpers";

const email = "laura.fisio@example.com";

describe("POST /auth/login", () => {
  beforeEach(givenNewSessionsAreSaved);

  it("answers 200 with a token and the user's public data", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      token: expect.any(String),
      user: { id: 7, email, name: "Laura Gómez" },
    });
    expect(JSON.stringify(response.body)).not.toContain("password");
  });

  it("signs a token that carries the user and the session and lasts 15 minutes", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    const payload = jwt.verify(
      response.body.token,
      env.JWT_SECRET,
    ) as jwt.JwtPayload;
    expect(payload.userId).toBe(7);
    expect(payload.sessionId).toBe(SESSION_ID);
    expect(payload.exp! - payload.iat!).toBe(15 * 60);
  });

  it("signs the token with HS256", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    const decoded = jwt.decode(response.body.token, { complete: true });
    expect(decoded?.header.alg).toBe("HS256");
  });

  it("sets the refresh token in an httpOnly cookie that only goes to /auth", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(new RegExp(`^refreshToken=${SESSION_ID}\\.`));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Path=/auth");
    expect(cookie).toContain("SameSite=Lax");
    expect(response.body).not.toHaveProperty("refreshToken");
  });

  it("makes the cookie expire when the session it belongs to expires", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    const savedExpiry = sessions.create.mock.calls[0]?.[0].expiresAt;
    const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;
    expect(savedExpiry!.getTime() - Date.now()).toBeGreaterThan(
      sevenDaysInMs - 60_000,
    );
    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toContain(`Expires=${savedExpiry!.toUTCString()}`);
    expect(cookie).not.toContain("Max-Age");
  });

  it("saves only the hash of the refresh secret, never the secret", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    const secret = cookie.split(";")[0]!.split(".")[1]!;
    expect(sessions.create).toHaveBeenCalledWith({
      userId: 7,
      refreshTokenHash: hashRefreshSecret(secret),
      expiresAt: expect.any(Date),
    });
  });

  it("opens a session that lasts seven days", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    await api().post("/auth/login").send({ email, password: PASSWORD });

    const expiresAt = sessions.create.mock.calls[0]![0].expiresAt;
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(sevenDays - 5000);
    expect(expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(sevenDays);
  });

  it("opens no session when the password is wrong", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: "not-the-password" });

    expect(sessions.create).not.toHaveBeenCalled();
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("gives a token that opens the protected routes", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));
    patients.getAll.mockResolvedValue([]);

    const login = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });
    const response = await api().get("/patients").set(bearer(login.body.token));

    expect(response.status).toBe(200);
    expect(patients.getAll).toHaveBeenCalledWith(7);
  });

  it("answers 401 for a wrong password", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: "not-the-password" });

    expect(response.status).toBe(401);
    expect(response.body).not.toHaveProperty("token");
  });

  it("answers 401 for an email nobody registered", async () => {
    givenUsers();

    const response = await api()
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: PASSWORD });

    expect(response.status).toBe(401);
  });

  it("answers a wrong password exactly like an unknown email, so nobody can find out who has an account", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));

    const wrongPassword = await api()
      .post("/auth/login")
      .send({ email, password: "not-the-password" });
    const unknownEmail = await api()
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: PASSWORD });

    expect(wrongPassword.status).toBe(unknownEmail.status);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body).toEqual({
      code: "invalid_credentials",
      message: "Invalid credentials",
    });
  });

  it("answers 500 without leaking the database error", async () => {
    users.findByEmail.mockRejectedValue(
      new Error("password authentication failed"),
    );

    const response = await api()
      .post("/auth/login")
      .send({ email, password: PASSWORD });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("finds the user whatever the case and spaces of the email", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email: "  LAURA.Fisio@example.com ", password: PASSWORD });

    expect(response.status).toBe(200);
    expect(users.findByEmail).toHaveBeenCalledWith(email);
  });

  it("lets in a user whose password is shorter than today's minimum", async () => {
    givenUsers(await aUserWithPassword("old", { id: 7, email }));

    const response = await api()
      .post("/auth/login")
      .send({ email, password: "old" });

    expect(response.status).toBe(200);
  });

  it.each([
    ["no body", {}, ["email", "password"]],
    ["an email without @", { email: "laura", password: PASSWORD }, ["email"]],
    ["an empty password", { email, password: "" }, ["password"]],
    ["a password that is a number", { email, password: 1234 }, ["password"]],
  ])(
    "answers 400 for %s, without looking anyone up",
    async (_case, body, fields) => {
      const response = await api().post("/auth/login").send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(...fields));
      expect(users.findByEmail).not.toHaveBeenCalled();
    },
  );
});
