import {
  buildRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshSecretMatches,
} from "../../src/modules/auth/refresh-token";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

describe("refresh token helpers", () => {
  it("generates a different secret every time", () => {
    expect(generateRefreshSecret()).not.toBe(generateRefreshSecret());
  });

  it("hashes the same secret to the same 64-character hash", () => {
    const hash = hashRefreshSecret("a-secret");

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRefreshSecret("a-secret")).toBe(hash);
  });

  it("matches a secret against its own hash only", () => {
    const storedHash = hashRefreshSecret("the-right-secret");

    expect(refreshSecretMatches("the-right-secret", storedHash)).toBe(true);
    expect(refreshSecretMatches("another-secret", storedHash)).toBe(false);
  });

  it("does not accept the stored hash itself as the secret", () => {
    const storedHash = hashRefreshSecret("the-right-secret");

    expect(refreshSecretMatches(storedHash, storedHash)).toBe(false);
  });

  it("does not match a stored hash of the wrong length", () => {
    expect(refreshSecretMatches("a-secret", "abc")).toBe(false);
  });

  it("reads back the session id and the secret it built", () => {
    const token = buildRefreshToken(SESSION_ID, "a-secret");

    expect(parseRefreshToken(token)).toEqual({
      sessionId: SESSION_ID,
      secret: "a-secret",
    });
  });

  it.each([
    ["an empty token", ""],
    ["no secret", SESSION_ID],
    ["an empty secret", `${SESSION_ID}.`],
    ["a session id that is not a uuid", "1.a-secret"],
    ["too many parts", `${SESSION_ID}.a.b`],
    ["unicode in the session id", "ñññññññÑ-1111-4111-8111-111111111111.a"],
  ])("rejects %s", (_case, token) => {
    expect(parseRefreshToken(token)).toBeUndefined();
  });
});
