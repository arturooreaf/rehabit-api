// No limiter mock here: this file tests the REAL rate limiters.
jest.mock("../../src/modules/auth/infra/repositories/user.repository");
jest.mock("../../src/modules/auth/infra/repositories/session.repository");

import { api } from "../helpers";
import { aUser } from "../builders";
import {
  aUserWithPassword,
  givenNewSessionsAreSaved,
  givenUsers,
  PASSWORD,
  users,
} from "./helpers";

const email = "laura.fisio@example.com";

// The limiters count per IP. test/setup-env.ts trusts one proxy, so X-Forwarded-For
// sets the client IP: each test uses its own IP and starts from zero.
let nextIp = 1;
const fromANewIp = () => ({ "X-Forwarded-For": `203.0.113.${nextIp++}` });

beforeEach(givenNewSessionsAreSaved);

describe("login and register attempts", () => {
  it("block the sixth failed login from the same IP with a 429", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));
    const ip = fromANewIp();

    for (let attempt = 1; attempt <= 5; attempt++) {
      const failed = await api()
        .post("/auth/login")
        .set(ip)
        .send({ email, password: "wrong" });
      expect(failed.status).toBe(401);
    }
    const sixth = await api()
      .post("/auth/login")
      .set(ip)
      .send({ email, password: PASSWORD });

    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({
      code: "too_many_requests",
      message: "Too many attempts. Please try again in 15 minutes.",
    });
  });

  it("do not count successful logins", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));
    const ip = fromANewIp();

    for (let attempt = 1; attempt <= 7; attempt++) {
      const response = await api()
        .post("/auth/login")
        .set(ip)
        .send({ email, password: PASSWORD });
      expect(response.status).toBe(200);
    }
  });

  it("are counted per IP: another IP can still log in", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));
    const attacker = fromANewIp();
    for (let attempt = 1; attempt <= 6; attempt++) {
      await api()
        .post("/auth/login")
        .set(attacker)
        .send({ email, password: "wrong" });
    }

    const response = await api()
      .post("/auth/login")
      .set(fromANewIp())
      .send({ email, password: PASSWORD });

    expect(response.status).toBe(200);
  });
});

describe("login attempts per account", () => {
  const failLoginFiveTimes = async (
    ip: ReturnType<typeof fromANewIp>,
    loginEmail: string,
  ) => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      await api()
        .post("/auth/login")
        .set(ip)
        .send({ email: loginEmail, password: "wrong" });
    }
  };

  it("do not lock another physio out from the same IP", async () => {
    const colleague = "pablo.fisio@example.com";
    givenUsers(
      await aUserWithPassword(PASSWORD, { email }),
      await aUserWithPassword(PASSWORD, { id: 2, email: colleague }),
    );
    const clinicRouter = fromANewIp();
    await failLoginFiveTimes(clinicRouter, email);

    const response = await api()
      .post("/auth/login")
      .set(clinicRouter)
      .send({ email: colleague, password: PASSWORD });

    expect(response.status).toBe(200);
  });

  it("count the same email in other case and with spaces as one account", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));
    const ip = fromANewIp();
    await failLoginFiveTimes(ip, email);

    const response = await api()
      .post("/auth/login")
      .set(ip)
      .send({ email: "  LAURA.Fisio@Example.COM ", password: PASSWORD });

    expect(response.status).toBe(429);
  });

  it("still count bodies without an email", async () => {
    const ip = fromANewIp();
    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await api()
        .post("/auth/login")
        .set(ip)
        .send({ password: "wrong" });
      expect(response.status).toBe(400);
    }

    const sixth = await api()
      .post("/auth/login")
      .set(ip)
      .send({ email: 42, password: "wrong" });

    expect(sixth.status).toBe(429);
  });
});

describe("register attempts", () => {
  const registration = (n: number) => ({
    email: `new.physio.${n}@example.com`,
    password: "Long-enough-2026",
    name: "Nuevo Fisio",
  });

  it("count successful registrations too and block the sixth from one IP", async () => {
    givenUsers();
    users.create.mockImplementation(async (newUser) => aUser(newUser));
    const ip = fromANewIp();

    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await api()
        .post("/auth/register")
        .set(ip)
        .send(registration(attempt));
      expect(response.status).toBe(201);
    }
    const sixth = await api()
      .post("/auth/register")
      .set(ip)
      .send(registration(6));

    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe("too_many_requests");
    expect(users.create).toHaveBeenCalledTimes(5);
  });

  it("have their own budget: failed logins do not block registering", async () => {
    givenUsers(await aUserWithPassword(PASSWORD, { email }));
    users.create.mockImplementation(async (newUser) => aUser(newUser));
    const ip = fromANewIp();
    for (let attempt = 1; attempt <= 6; attempt++) {
      await api()
        .post("/auth/login")
        .set(ip)
        .send({ email, password: "wrong" });
    }

    const response = await api()
      .post("/auth/register")
      .set(ip)
      .send(registration(99));

    expect(response.status).toBe(201);
  });
});

describe("the general limit", () => {
  it("answers 429 after 100 requests from the same IP", async () => {
    const ip = fromANewIp();

    for (let request = 1; request <= 100; request++) {
      const response = await api().get("/").set(ip);
      expect(response.status).toBe(200);
    }
    const extra = await api().get("/").set(ip);

    expect(extra.status).toBe(429);
    expect(extra.body).toEqual({
      code: "too_many_requests",
      message: "Too many requests. Please try again later.",
    });
  });

  it("tells the client its limit in the standard headers", async () => {
    const response = await api().get("/").set(fromANewIp());

    expect(response.headers["ratelimit-limit"]).toBe("100");
    expect(response.headers["ratelimit-remaining"]).toBe("99");
  });
});
