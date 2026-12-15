jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);

import { api } from "../helpers";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("GET /", () => {
  it("answers 200 with a welcome message", async () => {
    const response = await api().get("/");

    expect(response.status).toBe(200);
    expect(response.text).toBe("Welcome to Rehabit API");
  });
});

describe("the trace id", () => {
  it("comes back on every response as X-Trace-Id", async () => {
    const response = await api().get("/");

    expect(response.headers["x-trace-id"]).toMatch(UUID);
  });

  it("is different for every request", async () => {
    const first = await api().get("/");
    const second = await api().get("/");

    expect(first.headers["x-trace-id"]).not.toBe(second.headers["x-trace-id"]);
  });

  it("comes back on a body the JSON parser rejects", async () => {
    const response = await api()
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send("{not json");

    expect(response.status).toBe(400);
    expect(response.headers["x-trace-id"]).toMatch(UUID);
  });

  it("comes back on the documentation", async () => {
    const response = await api().get("/docs/");

    expect(response.headers["x-trace-id"]).toMatch(UUID);
  });
});

describe("the security headers", () => {
  it("do not reveal that the API runs on Express", async () => {
    const response = await api().get("/");

    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("forbid sniffing and framing on API responses", async () => {
    const response = await api().get("/this-route-does-not-exist");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["strict-transport-security"]).toContain("max-age=");
  });

  it("send a strict Content-Security-Policy on API responses", async () => {
    const response = await api().get("/");

    const policy = response.headers["content-security-policy"];
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("upgrade-insecure-requests");
  });

  it("let Swagger UI load over plain http in development", async () => {
    const response = await api().get("/docs/");

    const policy = response.headers["content-security-policy"];
    expect(policy).toContain("script-src 'self'");
    expect(policy).not.toContain("upgrade-insecure-requests");
  });
});

describe("an unknown route", () => {
  it("answers 404 route_not_found as JSON", async () => {
    const response = await api().get("/this-route-does-not-exist");

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      code: "route_not_found",
      message: "Route not found",
    });
  });

  it("answers the same 404 to a public path with an unknown method", async () => {
    const response = await api().put("/auth/login");

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("route_not_found");
  });

  // The routers that need a token check it first, so an unknown path under
  // them answers 401 to a stranger instead of revealing what is not there.
  it("answers 401, not 404, to an unknown path under a protected router", async () => {
    const response = await api().get("/patients/1/notes");

    expect(response.status).toBe(401);
  });
});

describe("the documentation", () => {
  it("serves Swagger UI at /docs/", async () => {
    const response = await api().get("/docs/");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text).toContain("swagger-ui");
  });
});

describe("CORS", () => {
  it("allows the configured front-end origins", async () => {
    const response = await api()
      .get("/")
      .set("Origin", "http://localhost:5173");

    expect(response.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("allows every origin in the comma-separated list", async () => {
    const response = await api()
      .get("/")
      .set("Origin", "http://localhost:4173");

    expect(response.headers["access-control-allow-origin"]).toBe(
      "http://localhost:4173",
    );
  });

  it("does not allow any other origin", async () => {
    const response = await api().get("/").set("Origin", "https://evil.example");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers the browser's preflight with the allowed methods", async () => {
    const response = await api()
      .options("/patients")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "PATCH");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-methods"]).toBe(
      "GET,POST,PATCH,DELETE",
    );
  });
});

describe("a body that is not valid JSON", () => {
  const sendBrokenJson = () =>
    api()
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": "a@example.com",');

  it("answers 400 invalid_json", async () => {
    const response = await sendBrokenJson();

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "invalid_json",
      message: "The request body is not valid JSON",
    });
  });

  it("does not leak the parser error to the client", async () => {
    const response = await sendBrokenJson();

    expect(JSON.stringify(response.body)).not.toContain("Unexpected");
    expect(response.body).not.toHaveProperty("stack");
  });
});

describe("a body over the 100 kB JSON limit", () => {
  it("answers 413 payload_too_large", async () => {
    const response = await api()
      .post("/auth/login")
      .send({ email: "a@example.com", password: "x".repeat(101 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      code: "payload_too_large",
      message: "The request body is too large",
    });
  });
});
