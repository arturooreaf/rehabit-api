jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import { api } from "../helpers";
import { aSession, SESSION_ID, sessions } from "./helpers";

const refreshCookie = {
  Cookie: `refreshToken=${SESSION_ID}.the-current-secret`,
};

describe.each(["/auth/refresh", "/auth/logout"])(
  "POST %s from a browser",
  (path) => {
    beforeEach(() => {
      sessions.findById.mockResolvedValue(aSession());
      sessions.rotate.mockResolvedValue(aSession());
    });

    it.each([
      ["another site", "https://evil.example"],
      ["an allowed host on another port", "http://localhost:3001"],
      ["an allowed origin with a trailing slash", "http://localhost:5173/"],
      ["an opaque origin (sandboxed iframe, file://)", "null"],
      ["an empty origin", ""],
    ])("answers 403 origin_not_allowed to %s", async (_case, origin) => {
      const response = await api()
        .post(path)
        .set(refreshCookie)
        .set("Origin", origin);

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        code: "origin_not_allowed",
        message: "Origin not allowed",
      });
      expect(sessions.findById).not.toHaveBeenCalled();
      expect(sessions.revoke).not.toHaveBeenCalled();
      expect(response.headers["set-cookie"]).toBeUndefined();
    });

    it.each(["http://localhost:5173", "http://localhost:4173"])(
      "lets the configured front end %s through",
      async (origin) => {
        const response = await api()
          .post(path)
          .set(refreshCookie)
          .set("Origin", origin);

        expect([200, 204]).toContain(response.status);
        expect(sessions.findById).toHaveBeenCalledWith(SESSION_ID);
      },
    );

    it("lets a request without Origin through (not a browser on another site)", async () => {
      const response = await api().post(path).set(refreshCookie);

      expect([200, 204]).toContain(response.status);
    });
  },
);
