jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/patients/infra/repositories/patient.repository");

import {
  api,
  DOCTOR_ID,
  invalidInputAt,
  OTHER_DOCTOR_ID,
  signedInAs,
} from "../helpers";
import { aPatient } from "../builders";
import { patients } from "./helpers";

const validBody = {
  name: "Marta Sánchez",
  age: 42,
  diagnosis: "Low back pain",
};

describe("POST /patients", () => {
  it("creates the patient and answers 201 with it", async () => {
    const created = aPatient({ id: 10, ...validBody });
    patients.create.mockResolvedValue(created);

    const response = await api()
      .post("/patients")
      .set(signedInAs())
      .send(validBody);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(created);
  });

  it("saves the patient under the doctor in the token", async () => {
    patients.create.mockResolvedValue(aPatient());

    await api().post("/patients").set(signedInAs(DOCTOR_ID)).send(validBody);

    expect(patients.create).toHaveBeenCalledWith(validBody, DOCTOR_ID);
  });

  it("ignores an owner_id sent in the body", async () => {
    patients.create.mockResolvedValue(aPatient());

    await api()
      .post("/patients")
      .set(signedInAs(DOCTOR_ID))
      .send({ ...validBody, owner_id: OTHER_DOCTOR_ID });

    expect(patients.create).toHaveBeenCalledWith(validBody, DOCTOR_ID);
  });

  it("accepts a patient without a diagnosis", async () => {
    const { diagnosis: _diagnosis, ...withoutDiagnosis } = aPatient();
    patients.create.mockResolvedValue(withoutDiagnosis);

    const response = await api()
      .post("/patients")
      .set(signedInAs())
      .send({ name: "Marta Sánchez", age: 42 });

    expect(response.status).toBe(201);
  });

  it("trims the name and the diagnosis before saving them", async () => {
    patients.create.mockResolvedValue(aPatient());

    await api().post("/patients").set(signedInAs()).send({
      name: "  Marta Sánchez ",
      age: 42,
      diagnosis: " Low back pain ",
    });

    expect(patients.create).toHaveBeenCalledWith(validBody, DOCTOR_ID);
  });

  it.each([
    ["accents and ñ", "Íñigo Martínez-Núñez"],
    ["an apostrophe", "Seán O'Connor"],
    ["a non-Latin script", "王小明"],
    ["exactly 100 characters", "M".repeat(100)],
  ])("accepts a name with %s", async (_case, name) => {
    patients.create.mockResolvedValue(aPatient({ name }));

    const response = await api()
      .post("/patients")
      .set(signedInAs())
      .send({ name, age: 42 });

    expect(response.status).toBe(201);
    expect(patients.create).toHaveBeenCalledWith({ name, age: 42 }, DOCTOR_ID);
  });

  it.each([0, 130])("accepts the age %p", async (age) => {
    patients.create.mockResolvedValue(aPatient({ age }));

    const response = await api()
      .post("/patients")
      .set(signedInAs())
      .send({ name: "Marta", age });

    expect(response.status).toBe(201);
  });

  it("answers 400 with every invalid field when the body is empty", async () => {
    const response = await api().post("/patients").set(signedInAs()).send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("name", "age"));
    expect(patients.create).not.toHaveBeenCalled();
  });

  it.each([
    ["no name", { age: 42 }, "name"],
    ["a null name", { name: null, age: 42 }, "name"],
    ["a name that is a number", { name: 123, age: 42 }, "name"],
    ["an empty name", { name: "", age: 42 }, "name"],
    ["a name made only of spaces", { name: "   ", age: 42 }, "name"],
    ["a name of 101 characters", { name: "M".repeat(101), age: 42 }, "name"],
    ["no age", { name: "Marta" }, "age"],
    ["a null age", { name: "Marta", age: null }, "age"],
    ["an age written in words", { name: "Marta", age: "forty-two" }, "age"],
    ["an age sent as text", { name: "Marta", age: "42" }, "age"],
    ["a negative age", { name: "Marta", age: -1 }, "age"],
    ["a decimal age", { name: "Marta", age: 42.5 }, "age"],
    ["an age over 130", { name: "Marta", age: 131 }, "age"],
    [
      "a diagnosis that is a number",
      { name: "Marta", age: 42, diagnosis: 7 },
      "diagnosis",
    ],
    [
      "an empty diagnosis",
      { name: "Marta", age: 42, diagnosis: "" },
      "diagnosis",
    ],
    [
      "a diagnosis of 101 characters",
      { name: "Marta", age: 42, diagnosis: "d".repeat(101) },
      "diagnosis",
    ],
  ])(
    "answers 400 for %s, without saving anything",
    async (_case, body, field) => {
      const response = await api()
        .post("/patients")
        .set(signedInAs())
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(field));
      expect(patients.create).not.toHaveBeenCalled();
    },
  );

  it("answers 500 without leaking the database error", async () => {
    patients.create.mockRejectedValue(new Error("value too long for varchar"));

    const response = await api()
      .post("/patients")
      .set(signedInAs())
      .send(validBody);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api().post("/patients").send(validBody);

    expect(response.status).toBe(401);
    expect(patients.create).not.toHaveBeenCalled();
  });
});
