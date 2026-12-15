import { parseEnv } from "../../src/common/config/env";

// Invented values: only their shape matters here.
const validEnv = {
  JWT_SECRET: "a".repeat(32),
  DATABASE_URL: "postgres://physio:secret@localhost:5432/rehabit_dev",
  CORS_ORIGIN: "http://localhost:5173",
  RESEND_API_KEY: "re_not_a_real_key",
  RESEND_FROM: "Rehabit <no-reply@example.com>",
};

function errorOf(source: NodeJS.ProcessEnv): string {
  try {
    parseEnv(source);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("parseEnv accepted an invalid environment");
}

describe("parseEnv", () => {
  it("applies the defaults when the optional variables are missing", () => {
    const env = parseEnv(validEnv);

    expect(env).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      TRUST_PROXY: false,
    });
    expect(env.LOG_LEVEL).toBeUndefined();
  });

  it("treats an empty value as not set, like a copied .env.example", () => {
    const env = parseEnv({ ...validEnv, PORT: "", TRUST_PROXY: "" });

    expect(env.PORT).toBe(3000);
    expect(env.TRUST_PROXY).toBe(false);
  });

  it("turns PORT into a number", () => {
    expect(parseEnv({ ...validEnv, PORT: "8080" }).PORT).toBe(8080);
  });

  it.each(["abc", "0", "70000", "80.5"])("rejects PORT=%s", (port) => {
    expect(errorOf({ ...validEnv, PORT: port })).toContain("PORT");
  });

  it.each([
    ["false", false],
    ["true", true],
    ["0", 0],
    ["1", 1],
    ["2", 2],
  ])("reads TRUST_PROXY=%s as %p", (raw, expected) => {
    expect(parseEnv({ ...validEnv, TRUST_PROXY: raw }).TRUST_PROXY).toBe(
      expected,
    );
  });

  it.each(["yes", "-1", "loopback", " 1"])("rejects TRUST_PROXY=%s", (raw) => {
    expect(errorOf({ ...validEnv, TRUST_PROXY: raw })).toContain("TRUST_PROXY");
  });

  it("splits CORS_ORIGIN into a list and trims every origin", () => {
    const env = parseEnv({
      ...validEnv,
      CORS_ORIGIN: "http://localhost:5173, https://app.example.com",
    });

    expect(env.CORS_ORIGIN).toEqual([
      "http://localhost:5173",
      "https://app.example.com",
    ]);
  });

  it("rejects a CORS_ORIGIN entry that is not a URL", () => {
    expect(
      errorOf({ ...validEnv, CORS_ORIGIN: "http://localhost:5173,,*" }),
    ).toContain("CORS_ORIGIN");
  });

  it("accepts a JWT_SECRET of exactly 32 characters", () => {
    expect(() =>
      parseEnv({ ...validEnv, JWT_SECRET: "b".repeat(32) }),
    ).not.toThrow();
  });

  it("rejects a JWT_SECRET of 31 characters", () => {
    expect(errorOf({ ...validEnv, JWT_SECRET: "b".repeat(31) })).toContain(
      "JWT_SECRET",
    );
  });

  it("rejects an unknown NODE_ENV and LOG_LEVEL", () => {
    const message = errorOf({
      ...validEnv,
      NODE_ENV: "staging",
      LOG_LEVEL: "verbose",
    });

    expect(message).toContain("NODE_ENV");
    expect(message).toContain("LOG_LEVEL");
  });

  it("names every missing required variable in one message", () => {
    const message = errorOf({});

    expect(message).toMatch(/^Invalid environment variables:/);
    for (const name of [
      "JWT_SECRET",
      "DATABASE_URL",
      "CORS_ORIGIN",
      "RESEND_API_KEY",
      "RESEND_FROM",
    ]) {
      expect(message).toContain(name);
    }
  });

  it("never prints a value in the error message", () => {
    const leakedSecret = "short-secret-🔑";

    const message = errorOf({
      ...validEnv,
      JWT_SECRET: leakedSecret,
      DATABASE_URL: "not a url with password hunter2",
    });

    expect(message).not.toContain(leakedSecret);
    expect(message).not.toContain("hunter2");
  });
});
