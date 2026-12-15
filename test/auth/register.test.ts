jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/auth/infra/repositories/user.repository");

import bcrypt from "bcrypt";
import { api, invalidInputAt } from "../helpers";
import { aUser } from "../builders";
import { givenUsers, PASSWORD, users } from "./helpers";

const newPhysio = {
  email: "laura.fisio@example.com",
  password: PASSWORD,
  name: "Laura Gómez",
};

// The repository returns what it was given, with an id: like the real INSERT.
function givenTheDatabaseSavesUsers() {
  users.create.mockImplementation(async (data) => ({ id: 1, ...data }));
}

describe("POST /auth/register", () => {
  it("creates the user and answers 201 with its public data", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    const response = await api().post("/auth/register").send(newPhysio);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 1,
      email: "laura.fisio@example.com",
      name: "Laura Gómez",
    });
  });

  it("never answers the password or its hash", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    const response = await api().post("/auth/register").send(newPhysio);

    expect(response.body).not.toHaveProperty("password");
    expect(response.body).not.toHaveProperty("passwordHash");
    expect(response.body).not.toHaveProperty("password_hash");
    expect(JSON.stringify(response.body)).not.toContain(PASSWORD);
  });

  it("stores a bcrypt hash of the password, never the password itself", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    await api().post("/auth/register").send(newPhysio);

    const saved = users.create.mock.calls[0]![0];
    expect(saved.passwordHash).not.toBe(PASSWORD);
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    await expect(bcrypt.compare(PASSWORD, saved.passwordHash)).resolves.toBe(
      true,
    );
  });

  it("hashes the same password differently every time (salt)", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    await api().post("/auth/register").send(newPhysio);
    await api()
      .post("/auth/register")
      .send({ ...newPhysio, email: "other@example.com" });

    const [first, second] = users.create.mock.calls.map(
      ([newUser]) => newUser.passwordHash,
    );
    expect(first).not.toBe(second);
  });

  it("answers 409 when the email is already registered, without creating anything", async () => {
    givenUsers(aUser({ email: "laura.fisio@example.com" }));

    const response = await api().post("/auth/register").send(newPhysio);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      code: "email_taken",
      message: "Email is already registered",
    });
    expect(users.create).not.toHaveBeenCalled();
  });

  it("answers 500 without leaking the database error", async () => {
    users.findByEmail.mockRejectedValue(new Error("connection terminated"));

    const response = await api().post("/auth/register").send(newPhysio);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("stores the email trimmed and lowercased, and the name trimmed", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    const response = await api()
      .post("/auth/register")
      .send({
        ...newPhysio,
        email: "  Laura.Fisio@Example.COM ",
        name: " Laura Gómez ",
      });

    expect(response.status).toBe(201);
    expect(users.findByEmail).toHaveBeenCalledWith("laura.fisio@example.com");
    expect(users.create.mock.calls[0]![0]).toMatchObject({
      email: "laura.fisio@example.com",
      name: "Laura Gómez",
    });
  });

  it("answers 409 for a registered email written in capitals", async () => {
    givenUsers(aUser({ email: "laura.fisio@example.com" }));

    const response = await api()
      .post("/auth/register")
      .send({ ...newPhysio, email: "LAURA.FISIO@EXAMPLE.COM" });

    expect(response.status).toBe(409);
    expect(users.create).not.toHaveBeenCalled();
  });

  it("keeps the spaces inside a password", async () => {
    givenUsers();
    givenTheDatabaseSavesUsers();
    const password = "  my long pass phrase  ";

    await api()
      .post("/auth/register")
      .send({ ...newPhysio, password });

    const saved = users.create.mock.calls[0]![0];
    await expect(bcrypt.compare(password, saved.passwordHash)).resolves.toBe(
      true,
    );
  });

  it.each([
    ["exactly 8 characters", "a".repeat(8)],
    ["exactly 72 bytes", "a".repeat(72)],
    ["accents and symbols", "Contraseña-ñ€"],
  ])("accepts a password of %s", async (_case, password) => {
    givenUsers();
    givenTheDatabaseSavesUsers();

    const response = await api()
      .post("/auth/register")
      .send({ ...newPhysio, password });

    expect(response.status).toBe(201);
  });

  it("answers 400 with every invalid field when the body is empty", async () => {
    const response = await api().post("/auth/register").send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("email", "password", "name"));
    expect(users.create).not.toHaveBeenCalled();
  });

  it.each([
    ["no email", { email: undefined }, "email"],
    ["a null email", { email: null }, "email"],
    ["an empty email", { email: "" }, "email"],
    ["an email without @", { email: "laura.example.com" }, "email"],
    ["an email without a domain", { email: "laura@" }, "email"],
    [
      "an email longer than 100 characters",
      { email: `${"l".repeat(89)}@example.com` },
      "email",
    ],
    ["no password", { password: undefined }, "password"],
    ["a null password", { password: null }, "password"],
    ["a password of 7 characters", { password: "a".repeat(7) }, "password"],
    ["a password of 73 bytes", { password: "a".repeat(73) }, "password"],
    // 37 characters, but "ñ" takes 2 bytes: 74 bytes for bcrypt.
    [
      "a password over 72 bytes in UTF-8",
      { password: "ñ".repeat(37) },
      "password",
    ],
    ["a password that is a number", { password: 12345678 }, "password"],
    ["no name", { name: undefined }, "name"],
    ["a name made only of spaces", { name: "   " }, "name"],
    ["a name of 101 characters", { name: "L".repeat(101) }, "name"],
  ])(
    "answers 400 for %s, without creating anything",
    async (_case, change, field) => {
      const response = await api()
        .post("/auth/register")
        .send({ ...newPhysio, ...change });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(field));
      expect(users.findByEmail).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it("never sends the rejected password back", async () => {
    const password = "short";

    const response = await api()
      .post("/auth/register")
      .send({ ...newPhysio, password });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain(password);
  });
});
