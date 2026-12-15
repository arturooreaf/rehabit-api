jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/patients/infra/repositories/patient.repository");

import jwt from "jsonwebtoken";
import { env } from "../../src/common/config/env";
import {
  api,
  expiredTokenFor,
  tokenFor,
  tokenSignedWithAnotherSecret,
} from "../helpers";
import { patients } from "../patients/helpers";

// authMiddleware, tested through a protected route (GET /patients).

// A token with "alg": "none" has no signature at all. A classic attack:
// it must never be accepted.
function unsignedToken(userId: number): string {
  const encode = (part: object) =>
    Buffer.from(JSON.stringify(part)).toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({ userId })}.`;
}

describe("the token on protected routes", () => {
  it("lets a valid token through", async () => {
    patients.getAll.mockResolvedValue([]);

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${tokenFor(1)}`);

    expect(response.status).toBe(200);
  });

  it("refuses a request without an Authorization header", async () => {
    const response = await api().get("/patients");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      code: "not_authenticated",
      message: "Token not provided",
    });
  });

  it.each([
    ["another scheme", `Basic ${Buffer.from("user:pass").toString("base64")}`],
    ["the token without Bearer", tokenFor(1)],
    ["Bearer with nothing after it", "Bearer "],
    ["bearer in lowercase", `bearer ${tokenFor(1)}`],
  ])("refuses %s", async (_case, header) => {
    const response = await api().get("/patients").set("Authorization", header);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("not_authenticated");
    expect(patients.getAll).not.toHaveBeenCalled();
  });

  it.each([
    ["an expired token", expiredTokenFor(1)],
    ["a token signed with another secret", tokenSignedWithAnotherSecret(1)],
    ["an unsigned token (alg none)", unsignedToken(1)],
    ["something that is not a token", "not.a.token"],
  ])("refuses %s as invalid or expired", async (_case, token) => {
    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      code: "invalid_token",
      message: "Invalid or expired token",
    });
    expect(patients.getAll).not.toHaveBeenCalled();
  });

  it("refuses a token whose payload was changed after signing", async () => {
    const [header, , signature] = tokenFor(1).split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ userId: 2 })).toString(
      "base64url",
    );

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${header}.${forgedPayload}.${signature}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("invalid_token");
    expect(patients.getAll).not.toHaveBeenCalled();
  });

  it("refuses a token signed with the right secret but another algorithm", async () => {
    const token = jwt.sign({ userId: 1 }, env.JWT_SECRET, {
      algorithm: "HS512",
      expiresIn: "1h",
    });

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("invalid_token");
    expect(patients.getAll).not.toHaveBeenCalled();
  });

  it.each([
    ["no userId", {}],
    ["userId as a string", { userId: "1" }],
    ["userId zero", { userId: 0 }],
    ["a negative userId", { userId: -3 }],
    ["a decimal userId", { userId: 1.5 }],
    ["userId null", { userId: null }],
    ["a sessionId that is not a uuid", { userId: 1, sessionId: "abc" }],
  ])("refuses a correctly signed token with %s", async (_case, payload) => {
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: "1h" });

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      code: "invalid_token",
      message: "Invalid or expired token",
    });
    expect(patients.getAll).not.toHaveBeenCalled();
  });

  it("refuses a correctly signed token whose payload is a plain string", async () => {
    const token = jwt.sign("7", env.JWT_SECRET);

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("invalid_token");
  });

  it("lets through a token that also carries its session id", async () => {
    patients.getAll.mockResolvedValue([]);
    const token = jwt.sign(
      { userId: 1, sessionId: "11111111-1111-4111-8111-111111111111" },
      env.JWT_SECRET,
      { expiresIn: "1h" },
    );

    const response = await api()
      .get("/patients")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(patients.getAll).toHaveBeenCalledWith(1);
  });
});
