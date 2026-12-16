import type { Request } from "express";
import { requireUserId } from "../../src/common/middlewares/auth.middleware";

describe("requireUserId", () => {
  it("returns the id of the user the token belongs to", () => {
    const req = { user: { userId: 7, sessionId: "a-session" } } as Request;

    expect(requireUserId(req)).toBe(7);
  });

  it("throws on a request that never went through authMiddleware", () => {
    expect(() => requireUserId({} as Request)).toThrow(/authMiddleware/);
  });
});
