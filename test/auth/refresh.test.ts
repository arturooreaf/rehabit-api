jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import jwt from "jsonwebtoken";
import { env } from "../../src/common/config/env";
import { hashRefreshSecret } from "../../src/modules/auth/refresh-token";
import { api } from "../helpers";
import { aSession, SESSION_ID, sessions } from "./helpers";

const withRefreshCookie = (token: string) => ({
  Cookie: `refreshToken=${token}`,
});
const currentToken = `${SESSION_ID}.the-current-secret`;

describe("POST /auth/refresh", () => {
  it("gives a new access token for the session and rotates the refresh token", async () => {
    sessions.findById.mockResolvedValue(aSession({ userId: 7 }));
    sessions.rotate.mockResolvedValue(aSession({ userId: 7 }));

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(200);
    const payload = jwt.verify(
      response.body.token,
      env.JWT_SECRET,
    ) as jwt.JwtPayload;
    expect(payload).toMatchObject({ userId: 7, sessionId: SESSION_ID });
    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(new RegExp(`^refreshToken=${SESSION_ID}\\.`));
    expect(cookie).not.toContain("the-current-secret");
    expect(sessions.rotate).toHaveBeenCalledWith(
      SESSION_ID,
      hashRefreshSecret("the-current-secret"),
      expect.not.stringMatching(hashRefreshSecret("the-current-secret")),
    );
  });

  it("keeps the cookie expiry at the session's absolute end instead of 7 more days", async () => {
    const sessionEnd = new Date("2027-01-03T09:30:00.000Z");
    sessions.findById.mockResolvedValue(aSession({ expiresAt: sessionEnd }));
    sessions.rotate.mockResolvedValue(aSession({ expiresAt: sessionEnd }));

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toContain(`Expires=${sessionEnd.toUTCString()}`);
    expect(cookie).not.toContain("Max-Age");
  });

  it("answers 401 without a cookie", async () => {
    const response = await api().post("/auth/refresh");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      code: "session_expired",
      message: "Session expired",
    });
    expect(sessions.findById).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty cookie", ""],
    ["no secret", SESSION_ID],
    ["a session id that is not a uuid", "1.the-current-secret"],
    ["too many parts", `${SESSION_ID}.a.b`],
  ])("answers 401 for %s", async (_case, token) => {
    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(token));

    expect(response.status).toBe(401);
    expect(sessions.findById).not.toHaveBeenCalled();
  });

  it("answers 401 and clears the cookie for a session that does not exist", async () => {
    sessions.findById.mockResolvedValue(undefined);

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(401);
    expect(response.headers["set-cookie"]?.[0]).toMatch(/^refreshToken=;/);
  });

  it("answers 401 for a revoked session", async () => {
    sessions.findById.mockResolvedValue(aSession({ revokedAt: new Date() }));

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(401);
    expect(sessions.rotate).not.toHaveBeenCalled();
  });

  it("answers 401 for an expired session", async () => {
    sessions.findById.mockResolvedValue(
      aSession({ expiresAt: new Date(Date.now() - 1000) }),
    );

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(401);
    expect(sessions.rotate).not.toHaveBeenCalled();
  });

  it("revokes the whole session when an old refresh token comes back", async () => {
    sessions.findById.mockResolvedValue(aSession());

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(`${SESSION_ID}.an-old-secret`));

    expect(response.status).toBe(401);
    expect(sessions.revoke).toHaveBeenCalledWith(SESSION_ID);
    expect(sessions.rotate).not.toHaveBeenCalled();
  });

  it("gives only an access token for the previous refresh token within the grace window", async () => {
    sessions.findById.mockResolvedValue(
      aSession({
        refreshTokenHash: hashRefreshSecret("the-next-secret"),
        previousRefreshTokenHash: hashRefreshSecret("the-current-secret"),
        rotatedAt: new Date(Date.now() - 5 * 1000),
      }),
    );

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(200);
    const payload = jwt.verify(
      response.body.token,
      env.JWT_SECRET,
    ) as jwt.JwtPayload;
    expect(payload).toMatchObject({ userId: 7, sessionId: SESSION_ID });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(sessions.rotate).not.toHaveBeenCalled();
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("revokes the session for the previous refresh token once the grace window is over", async () => {
    sessions.findById.mockResolvedValue(
      aSession({
        refreshTokenHash: hashRefreshSecret("the-next-secret"),
        previousRefreshTokenHash: hashRefreshSecret("the-current-secret"),
        rotatedAt: new Date(Date.now() - 31 * 1000),
      }),
    );

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(401);
    expect(sessions.revoke).toHaveBeenCalledWith(SESSION_ID);
  });

  it("gives the loser of two refreshes at once an access token and keeps its cookie", async () => {
    sessions.findById.mockResolvedValueOnce(aSession()).mockResolvedValueOnce(
      aSession({
        refreshTokenHash: hashRefreshSecret("the-winner-secret"),
        previousRefreshTokenHash: hashRefreshSecret("the-current-secret"),
        rotatedAt: new Date(),
      }),
    );
    sessions.rotate.mockResolvedValue(undefined);

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("answers 401 to the loser of two refreshes at once when the session ended meanwhile, without revoking", async () => {
    sessions.findById.mockResolvedValueOnce(aSession()).mockResolvedValueOnce(
      aSession({
        revokedAt: new Date(),
        previousRefreshTokenHash: hashRefreshSecret("the-current-secret"),
        rotatedAt: new Date(),
      }),
    );
    sessions.rotate.mockResolvedValue(undefined);

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(401);
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("answers 500 without details when the database fails", async () => {
    sessions.findById.mockRejectedValue(new Error("connection refused"));

    const response = await api()
      .post("/auth/refresh")
      .set(withRefreshCookie(currentToken));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });
});
