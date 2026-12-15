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

describe("GET /appointments/:id", () => {
  it("answers with the appointment", async () => {
    const appointment = anAppointment({ id: 100 });
    appointments.getById.mockResolvedValue(appointment);

    const response = await api().get("/appointments/100").set(signedInAs());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(asJson(appointment));
    expect(appointments.getById).toHaveBeenCalledWith(100, DOCTOR_ID);
  });

  it("answers 404 when the appointment does not exist", async () => {
    appointments.getById.mockResolvedValue(undefined);

    const response = await api().get("/appointments/999").set(signedInAs());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "appointment_not_found",
      message: "Appointment not found",
    });
  });

  it("user B gets 404 reading user A's appointment", async () => {
    appointments.getById.mockResolvedValue(undefined);

    const response = await api()
      .get("/appointments/100")
      .set(signedInAs(OTHER_DOCTOR_ID));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "appointment_not_found",
      message: "Appointment not found",
    });
    expect(appointments.getById).toHaveBeenCalledWith(100, OTHER_DOCTOR_ID);
  });

  it.each(["abc", "0", "-3", "1.5", "0x10"])(
    "answers 400 for the id %p, without asking the database",
    async (id) => {
      const response = await api().get(`/appointments/${id}`).set(signedInAs());

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt("id"));
      expect(appointments.getById).not.toHaveBeenCalled();
    },
  );

  it("answers 500 without leaking the database error", async () => {
    appointments.getById.mockRejectedValue(
      new Error("relation does not exist"),
    );

    const response = await api().get("/appointments/100").set(signedInAs());

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("refuses a request without a token", async () => {
    const response = await api().get("/appointments/100");

    expect(response.status).toBe(401);
    expect(appointments.getById).not.toHaveBeenCalled();
  });
});
