// No limiter mock: the real login limiter, with the app trusting no proxy.
jest.mock("../../src/common/config/env", () => {
  const actual = jest.requireActual("../../src/common/config/env");
  return { ...actual, env: { ...actual.env, TRUST_PROXY: false } };
});
jest.mock("../../src/modules/auth/infra/repositories/user.repository");

import { api } from "../helpers";
import { givenUsers } from "./helpers";

describe("with TRUST_PROXY=false", () => {
  it("a new X-Forwarded-For on every attempt does not reset the login limit", async () => {
    givenUsers();
    const attempt = (spoofedIp: string) =>
      api()
        .post("/auth/login")
        .set("X-Forwarded-For", spoofedIp)
        .send({ email: "nobody@example.com", password: "a-wrong-guess" });

    for (let n = 1; n <= 5; n++) {
      expect((await attempt(`198.51.100.${n}`)).status).toBe(401);
    }
    const sixth = await attempt("198.51.100.250");

    expect(sixth.status).toBe(429);
  });
});
