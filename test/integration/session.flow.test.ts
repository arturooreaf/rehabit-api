jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);

import request from "supertest";
import app from "../../src/app";
import { countRows, pool, resetDatabase } from "./db";

beforeEach(resetDatabase);
afterAll(() => pool.end());

const email = "laura.fisio@example.com";
const password = "Physio-Test-2026!";

async function registerAndLogin() {
  const browser = request.agent(app);
  await browser
    .post("/auth/register")
    .send({ email, password, name: "Laura Gómez" })
    .expect(201);
  await browser.post("/auth/login").send({ email, password }).expect(200);
  return browser;
}

function refreshCookieOf(response: request.Response): string {
  const header = response.headers["set-cookie"]?.[0] ?? "";
  return header.split(";")[0]!;
}

describe("a session from login to logout", () => {
  it("refreshes, logs out, and then refuses to refresh", async () => {
    const browser = await registerAndLogin();
    expect(await countRows("sessions")).toBe(1);

    const refreshed = await browser.post("/auth/refresh").expect(200);
    await browser
      .get("/patients")
      .set("Authorization", `Bearer ${refreshed.body.token}`)
      .expect(200);

    await browser.post("/auth/logout").expect(204);
    const revoked = await pool.query("SELECT revoked_at FROM sessions");
    expect(revoked.rows[0].revoked_at).not.toBeNull();

    await request(app).post("/auth/refresh").expect(401);
  });

  it("revokes the session when a stolen refresh token is used and the real one comes back", async () => {
    const browser = await registerAndLogin();
    const afterFirstRefresh = await browser.post("/auth/refresh").expect(200);
    const stolenCopy = refreshCookieOf(afterFirstRefresh);

    const thief = await request(app)
      .post("/auth/refresh")
      .set("Cookie", stolenCopy)
      .expect(200);

    await pool.query(
      "UPDATE sessions SET rotated_at = now() - interval '31 seconds'",
    );
    await browser.post("/auth/refresh").expect(401);
    await request(app)
      .post("/auth/refresh")
      .set("Cookie", refreshCookieOf(thief))
      .expect(401);
    const session = await pool.query("SELECT revoked_at FROM sessions");
    expect(session.rows[0].revoked_at).not.toBeNull();
  });

  it("keeps the session alive when two tabs refresh at the same time", async () => {
    const browser = await registerAndLogin();

    const [first, second] = await Promise.all([
      browser.post("/auth/refresh"),
      browser.post("/auth/refresh"),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const session = await pool.query("SELECT revoked_at FROM sessions");
    expect(session.rows[0].revoked_at).toBeNull();
    await browser.post("/auth/refresh").expect(200);
  });

  it("keeps the sessions of two devices apart", async () => {
    const laptop = await registerAndLogin();
    const phone = request.agent(app);
    await phone.post("/auth/login").send({ email, password }).expect(200);

    await laptop.post("/auth/logout").expect(204);

    await phone.post("/auth/refresh").expect(200);
    await laptop.post("/auth/refresh").expect(401);
  });
});
