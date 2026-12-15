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

describe("GET /patients/:id", () => {
  it("answers with the patient", async () => {
    const marta = aPatient({ id: 10, owner_id: DOCTOR_ID });
    patients.getById.mockResolvedValue(marta);

    const response = await api().get("/patients/10").set(signedInAs(DOCTOR_ID));

    expect(response.status).toBe(200);
    expect(response.body).toEqual(marta);
    expect(patients.getById).toHaveBeenCalledWith(10, DOCTOR_ID);
  });

  it("answers 404 when the patient does not exist", async () => {
    patients.getById.mockResolvedValue(undefined);

    const response = await api().get("/patients/999").set(signedInAs());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
  });

  it("user B gets 404 reading user A's patient", async () => {
    patients.getById.mockResolvedValue(undefined);

    const response = await api()
      .get("/patients/10")
      .set(signedInAs(OTHER_DOCTOR_ID));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
    expect(patients.getById).toHaveBeenCalledWith(10, OTHER_DOCTOR_ID);
  });

  it.each(["abc", "1a", "0", "-3", "1.5", "0x10", "1e3", "2147483648"])(
    "answers 400 for the id %p, without asking the database",
    async (id) => {
      const response = await api().get(`/patients/${id}`).set(signedInAs());

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt("id"));
      expect(patients.getById).not.toHaveBeenCalled();
    },
  );

  it("answers 500 without leaking the database error", async () => {
    patients.getById.mockRejectedValue(new Error("syntax error at or near"));

    const response = await api().get("/patients/10").set(signedInAs());

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api().get("/patients/10");

    expect(response.status).toBe(401);
    expect(patients.getById).not.toHaveBeenCalled();
  });
});
