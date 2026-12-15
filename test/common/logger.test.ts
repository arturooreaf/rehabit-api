import { Writable } from "node:stream";
import pino from "pino";
import { logRedaction } from "../../src/common/logger";

// A logger with the API's redaction that writes into a string, so the test
// reads exactly what would reach the log files.
function logOnce(fields: object): string {
  let written = "";
  const sink = new Writable({
    write(chunk, _encoding, done) {
      written += chunk.toString();
      done();
    },
  });
  pino({ redact: logRedaction }, sink).info(fields, "a log line");
  return written;
}

const SECRET = "s3cret-value-that-must-not-appear";

describe("the logger redaction", () => {
  it.each([
    ["a top-level password", { password: SECRET }],
    ["a password one level down", { body: { password: SECRET } }],
    ["a password two levels down", { req: { body: { password: SECRET } } }],
    ["a token", { token: SECRET }],
    ["a nested refresh token", { session: { refreshToken: SECRET } }],
    [
      "the Authorization header",
      { req: { headers: { authorization: SECRET } } },
    ],
    ["the Cookie header", { req: { headers: { cookie: SECRET } } }],
    ["the Set-Cookie header", { res: { headers: { "set-cookie": SECRET } } }],
    ["a password hash", { user: { passwordHash: SECRET } }],
    ["a password hash as a column", { row: { password_hash: SECRET } }],
    ["a refresh token hash", { session: { refreshTokenHash: SECRET } }],
    [
      "a refresh token hash as a column",
      { row: { refresh_token_hash: SECRET } },
    ],
  ])("hides %s", (_case, fields) => {
    const line = logOnce(fields);

    expect(line).not.toContain(SECRET);
    expect(line).toContain("[REDACTED]");
  });

  it("hides the values PostgreSQL puts in an error detail but keeps the code", () => {
    const uniqueViolation = Object.assign(new Error("duplicate key value"), {
      code: "23505",
      constraint: "users_email_lower_unique",
      detail: "Key (lower(email))=(laura.fisio@example.com) already exists.",
    });

    const line = logOnce({ err: uniqueViolation });

    expect(line).not.toContain("laura.fisio@example.com");
    expect(line).toContain("23505");
    expect(line).toContain("users_email_lower_unique");
  });

  it("keeps the fields that are safe to read", () => {
    const line = logOnce({ userId: 7, sessionId: "abc" });

    expect(JSON.parse(line)).toMatchObject({ userId: 7, sessionId: "abc" });
  });
});
