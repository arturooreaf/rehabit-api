import * as sessions from "../../src/modules/auth/infra/repositories/session.repository";
import { insertUser, pool, resetDatabase } from "./db";

beforeEach(resetDatabase);
afterAll(() => pool.end());

const aWeekFromNow = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const hashOf = (letter: string) => letter.repeat(64);

describe("session repository", () => {
  it("creates a session with a random id and finds it again", async () => {
    const user = await insertUser();
    const expiresAt = aWeekFromNow();

    const created = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt,
    });
    const found = await sessions.findById(created.id);

    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(found).toEqual({
      id: created.id,
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      previousRefreshTokenHash: null,
      rotatedAt: null,
      expiresAt,
      revokedAt: null,
      lastUsedAt: null,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
  });

  it("gives every session its own id", async () => {
    const user = await insertUser();
    const newSession = {
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    };

    const first = await sessions.create(newSession);
    const second = await sessions.create(newSession);

    expect(first.id).not.toBe(second.id);
  });

  it("finds nothing for an id that does not exist", async () => {
    const found = await sessions.findById(
      "00000000-0000-4000-8000-000000000000",
    );

    expect(found).toBeUndefined();
  });

  it("rotates the refresh token hash and records the use", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    });

    const rotated = await sessions.rotate(session.id, hashOf("a"), hashOf("b"));

    expect(rotated?.refreshTokenHash).toBe(hashOf("b"));
    expect(rotated?.lastUsedAt).toBeInstanceOf(Date);
    expect(rotated?.expiresAt).toEqual(session.expiresAt);
    expect(rotated?.previousRefreshTokenHash).toBe(hashOf("a"));
    expect(rotated?.rotatedAt).toBeInstanceOf(Date);
  });

  it("does not rotate when the hash already changed (two refreshes at once)", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    });
    await sessions.rotate(session.id, hashOf("a"), hashOf("b"));

    const rotatedAgain = await sessions.rotate(
      session.id,
      hashOf("a"),
      hashOf("c"),
    );

    expect(rotatedAgain).toBeUndefined();
    expect((await sessions.findById(session.id))?.refreshTokenHash).toBe(
      hashOf("b"),
    );
  });

  it("does not rotate a revoked session", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    });
    await sessions.revoke(session.id);

    const rotated = await sessions.rotate(session.id, hashOf("a"), hashOf("b"));

    expect(rotated).toBeUndefined();
  });

  it("does not rotate an expired session", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: new Date(Date.now() - 1000),
    });

    const rotated = await sessions.rotate(session.id, hashOf("a"), hashOf("b"));

    expect(rotated).toBeUndefined();
  });

  it("revokes a session once and keeps the first revocation time", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    });

    await sessions.revoke(session.id);
    const firstRevocation = (await sessions.findById(session.id))?.revokedAt;
    await sessions.revoke(session.id);

    const found = await sessions.findById(session.id);
    expect(firstRevocation).toBeInstanceOf(Date);
    expect(found?.revokedAt).toEqual(firstRevocation);
  });

  it("deletes the sessions of a deleted user", async () => {
    const user = await insertUser();
    const session = await sessions.create({
      userId: user.id,
      refreshTokenHash: hashOf("a"),
      expiresAt: aWeekFromNow(),
    });

    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);

    expect(await sessions.findById(session.id)).toBeUndefined();
  });
});
