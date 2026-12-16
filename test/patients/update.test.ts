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

describe("PATCH /patients/:id", () => {
  it("updates the patient and answers 200 with it", async () => {
    const updated = aPatient({ id: 10, diagnosis: "Recovered" });
    patients.update.mockResolvedValue(updated);

    const response = await api()
      .patch("/patients/10")
      .set(signedInAs())
      .send({ diagnosis: "Recovered" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(updated);
  });

  it("only sends the fields it knows to the database", async () => {
    patients.update.mockResolvedValue(aPatient({ id: 10 }));

    await api()
      .patch("/patients/10")
      .set(signedInAs())
      .send({ diagnosis: "Recovered", ownerId: OTHER_DOCTOR_ID, id: 99 });

    expect(patients.update).toHaveBeenCalledWith(10, DOCTOR_ID, {
      diagnosis: "Recovered",
    });
  });

  it("clears the diagnosis when it is sent as null", async () => {
    patients.update.mockResolvedValue(aPatient({ id: 10, diagnosis: null }));

    const response = await api()
      .patch("/patients/10")
      .set(signedInAs())
      .send({ diagnosis: null });

    expect(response.status).toBe(200);
    expect(response.body.diagnosis).toBeNull();
    expect(patients.update).toHaveBeenCalledWith(10, DOCTOR_ID, {
      diagnosis: null,
    });
  });

  it("answers 404 when the patient does not exist", async () => {
    patients.update.mockResolvedValue(undefined);

    const response = await api()
      .patch("/patients/999")
      .set(signedInAs())
      .send({ age: 43 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
  });

  it("user B gets 404 updating user A's patient", async () => {
    patients.update.mockResolvedValue(undefined);

    const response = await api()
      .patch("/patients/10")
      .set(signedInAs(OTHER_DOCTOR_ID))
      .send({ diagnosis: "Recovered" });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
    expect(patients.update).toHaveBeenCalledWith(10, OTHER_DOCTOR_ID, {
      diagnosis: "Recovered",
    });
  });

  it.each([
    ["an empty body", {}],
    ["only fields it does not know", { nickname: "Martita", ownerId: 2 }],
  ])(
    "answers 400 for %s, as there is nothing to update",
    async (_case, body) => {
      const response = await api()
        .patch("/patients/10")
        .set(signedInAs())
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(""));
      expect(patients.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a name that is a number", { name: 123 }, "name"],
    ["a null name", { name: null }, "name"],
    ["a name made only of spaces", { name: "  " }, "name"],
    ["a name of 101 characters", { name: "M".repeat(101) }, "name"],
    ["an age written in words", { age: "forty-three" }, "age"],
    ["an age over 130", { age: 131 }, "age"],
    ["a diagnosis that is a list", { diagnosis: ["a", "b"] }, "diagnosis"],
  ])("answers 400 for %s", async (_case, body, field) => {
    const response = await api()
      .patch("/patients/10")
      .set(signedInAs())
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt(field));
    expect(patients.update).not.toHaveBeenCalled();
  });

  it("answers 400 for both a bad id and a bad body at once", async () => {
    const response = await api()
      .patch("/patients/1.5")
      .set(signedInAs())
      .send({ age: -1 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("id", "age"));
    expect(patients.update).not.toHaveBeenCalled();
  });

  it("answers 400 for an id that is not a number", async () => {
    const response = await api()
      .patch("/patients/abc")
      .set(signedInAs())
      .send({ age: 43 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("id"));
    expect(patients.update).not.toHaveBeenCalled();
  });

  it("answers 500 without leaking the database error", async () => {
    patients.update.mockRejectedValue(new Error("deadlock detected"));

    const response = await api()
      .patch("/patients/10")
      .set(signedInAs())
      .send({ age: 43 });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api().patch("/patients/10").send({ age: 43 });

    expect(response.status).toBe(401);
    expect(patients.update).not.toHaveBeenCalled();
  });
});
