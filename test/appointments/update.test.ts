jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock(
  "../../src/modules/appointments/infra/repositories/appointment.repository",
);

import {
  api,
  DOCTOR_ID,
  invalidInputAt,
  OTHER_DOCTOR_ID,
  signedInAs,
} from "../helpers";
import { anAppointment } from "../builders";
import { appointments, asJson } from "./helpers";

describe("PATCH /appointments/:id", () => {
  it("updates the appointment and answers 200 with it", async () => {
    const updated = anAppointment({ id: 100, reason: "Follow-up" });
    appointments.update.mockResolvedValue(updated);

    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs())
      .send({ reason: "Follow-up" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(asJson(updated));
    expect(appointments.update).toHaveBeenCalledWith(100, DOCTOR_ID, {
      reason: "Follow-up",
    });
  });

  it("clears the reason when it is sent as null", async () => {
    appointments.update.mockResolvedValue(anAppointment({ reason: null }));

    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs())
      .send({ reason: null });

    expect(response.status).toBe(200);
    expect(response.body.reason).toBeNull();
    expect(appointments.update).toHaveBeenCalledWith(100, DOCTOR_ID, {
      reason: null,
    });
  });

  it("answers 404 when the appointment does not exist", async () => {
    appointments.update.mockResolvedValue(undefined);

    const response = await api()
      .patch("/appointments/999")
      .set(signedInAs())
      .send({ reason: "Follow-up" });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "appointment_not_found",
      message: "Appointment not found",
    });
  });

  it("user B gets 404 updating user A's appointment", async () => {
    appointments.update.mockResolvedValue(undefined);

    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs(OTHER_DOCTOR_ID))
      .send({ reason: "Follow-up" });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "appointment_not_found",
      message: "Appointment not found",
    });
    expect(appointments.update).toHaveBeenCalledWith(100, OTHER_DOCTOR_ID, {
      reason: "Follow-up",
    });
  });

  it("moves the appointment to a new date", async () => {
    appointments.update.mockResolvedValue(anAppointment());

    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs())
      .send({ date: "2026-12-02T10:00:00.000Z" });

    expect(response.status).toBe(200);
    expect(appointments.update).toHaveBeenCalledWith(100, DOCTOR_ID, {
      date: "2026-12-02T10:00:00.000Z",
    });
  });

  it.each(["abc", "0", "-1", "1.5", "0x10"])(
    "answers 400 for the id %p, without updating anything",
    async (id) => {
      const response = await api()
        .patch(`/appointments/${id}`)
        .set(signedInAs())
        .send({ reason: "Follow-up" });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt("id"));
      expect(appointments.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["an empty body", {}],
    ["only fields it does not know", { patientId: 11, status: "paid" }],
  ])(
    "answers 400 for %s, as there is nothing to update",
    async (_case, body) => {
      const response = await api()
        .patch("/appointments/100")
        .set(signedInAs())
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(""));
      expect(appointments.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a date that is not a date", { date: "not a date" }, "date"],
    ["a null date", { date: null }, "date"],
    ["a reason made only of spaces", { reason: "  " }, "reason"],
    ["a reason of 256 characters", { reason: "r".repeat(256) }, "reason"],
  ])("answers 400 for %s", async (_case, body, field) => {
    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs())
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt(field));
    expect(appointments.update).not.toHaveBeenCalled();
  });

  it("answers 500 without leaking the database error", async () => {
    appointments.update.mockRejectedValue(new Error("invalid input syntax"));

    const response = await api()
      .patch("/appointments/100")
      .set(signedInAs())
      .send({ reason: "Follow-up" });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api()
      .patch("/appointments/100")
      .send({ reason: "Follow-up" });

    expect(response.status).toBe(401);
    expect(appointments.update).not.toHaveBeenCalled();
  });
});
