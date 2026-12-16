jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import { hashRefreshSecret } from "../../src/modules/auth/refresh-token";
import { api } from "../helpers";
import { aSession, SESSION_ID, sessions } from "./helpers";

const withRefreshCookie = (token: string) => ({
  Cookie: `refreshToken=${token}`,
});

describe("POST /auth/logout", () => {
  it("revokes the session and clears the cookie", async () => {
    sessions.findById.mockResolvedValue(aSession());

    const response = await api()
      .post("/auth/logout")
      .set(withRefreshCookie(`${SESSION_ID}.the-current-secret`));

    expect(response.status).toBe(204);
    expect(sessions.revoke).toHaveBeenCalledWith(SESSION_ID);
    expect(response.headers["set-cookie"]?.[0]).toMatch(
      /^refreshToken=;.*Path=\/auth/,
    );
  });

  it("revokes the session with the previous refresh token within the grace window", async () => {
    sessions.findById.mockResolvedValue(
      aSession({
        refreshTokenHash: hashRefreshSecret("the-next-secret"),
        previousRefreshTokenHash: hashRefreshSecret("the-current-secret"),
        rotatedAt: new Date(),
      }),
    );

    const response = await api()
      .post("/auth/logout")
      .set(withRefreshCookie(`${SESSION_ID}.the-current-secret`));

    expect(response.status).toBe(204);
    expect(sessions.revoke).toHaveBeenCalledWith(SESSION_ID);
  });

  it("answers 204 without a cookie, so logging out twice is harmless", async () => {
    const response = await api().post("/auth/logout");

    expect(response.status).toBe(204);
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("does not revoke a session with a token whose secret does not match", async () => {
    sessions.findById.mockResolvedValue(aSession());

    const response = await api()
      .post("/auth/logout")
      .set(withRefreshCookie(`${SESSION_ID}.a-guessed-secret`));

    expect(response.status).toBe(204);
    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("answers 204 for a session that does not exist", async () => {
    sessions.findById.mockResolvedValue(undefined);

    const response = await api()
      .post("/auth/logout")
      .set(withRefreshCookie(`${SESSION_ID}.the-current-secret`));

    expect(response.status).toBe(204);
    expect(sessions.revoke).not.toHaveBeenCalled();
  });
});
