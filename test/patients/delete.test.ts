jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/patients/infra/repositories/patient.repository");

import { api, DOCTOR_ID, OTHER_DOCTOR_ID, signedInAs } from "../helpers";
import { patients } from "./helpers";

describe("DELETE /patients/:id", () => {
  it("deletes the patient and answers 204 with no body", async () => {
    patients.remove.mockResolvedValue(true);

    const response = await api().delete("/patients/10").set(signedInAs());

    expect(response.status).toBe(204);
    expect(response.body).toEqual({});
    expect(patients.remove).toHaveBeenCalledWith(10, DOCTOR_ID);
  });

  it("answers 404 when the patient does not exist", async () => {
    patients.remove.mockResolvedValue(false);

    const response = await api().delete("/patients/999").set(signedInAs());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
  });

  it("user B gets 404 deleting user A's patient", async () => {
    patients.remove.mockResolvedValue(false);

    const response = await api()
      .delete("/patients/10")
      .set(signedInAs(OTHER_DOCTOR_ID));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
    expect(patients.remove).toHaveBeenCalledWith(10, OTHER_DOCTOR_ID);
  });

  it.each(["abc", "0", "-3", "1.5"])(
    "answers 400 for the id %p, without deleting anything",
    async (id) => {
      const response = await api().delete(`/patients/${id}`).set(signedInAs());

      expect(response.status).toBe(400);
      expect(patients.remove).not.toHaveBeenCalled();
    },
  );

  it("answers 500 without leaking the database error", async () => {
    patients.remove.mockRejectedValue(new Error("permission denied for table"));

    const response = await api().delete("/patients/10").set(signedInAs());

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api().delete("/patients/10");

    expect(response.status).toBe(401);
    expect(patients.remove).not.toHaveBeenCalled();
  });
});
