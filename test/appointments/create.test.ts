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

const validBody = {
  patientId: 10,
  date: "2026-12-01T09:30:00.000Z",
  reason: "First physiotherapy session",
};

describe("POST /appointments", () => {
  it("creates the appointment and answers 201 with it", async () => {
    const created = anAppointment({ id: 100 });
    appointments.create.mockResolvedValue(created);

    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send(validBody);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(asJson(created));
  });

  it("sends only patientId, date and reason to the database", async () => {
    appointments.create.mockResolvedValue(anAppointment());

    await api()
      .post("/appointments")
      .set(signedInAs())
      .send({ ...validBody, id: 5, status: "paid" });

    expect(appointments.create).toHaveBeenCalledWith(validBody, DOCTOR_ID);
  });

  it("answers 500 without leaking the database error", async () => {
    appointments.create.mockRejectedValue(
      new Error(
        'violates foreign key constraint "appointments_patient_id_fkey"',
      ),
    );

    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send(validBody);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
    expect(JSON.stringify(response.body)).not.toContain("foreign key");
  });

  it("answers 404 when the patient does not exist", async () => {
    appointments.create.mockResolvedValue(undefined);

    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send({ ...validBody, patientId: 999 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
  });

  it("user B gets 404 booking an appointment for user A's patient", async () => {
    appointments.create.mockResolvedValue(undefined);

    const response = await api()
      .post("/appointments")
      .set(signedInAs(OTHER_DOCTOR_ID))
      .send(validBody);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "patient_not_found",
      message: "Patient not found",
    });
    expect(appointments.create).toHaveBeenCalledWith(
      validBody,
      OTHER_DOCTOR_ID,
    );
  });

  it("trims the reason before saving it", async () => {
    appointments.create.mockResolvedValue(anAppointment());

    await api()
      .post("/appointments")
      .set(signedInAs())
      .send({ ...validBody, reason: "  First physiotherapy session " });

    expect(appointments.create).toHaveBeenCalledWith(validBody, DOCTOR_ID);
  });

  it.each([
    ["a time zone offset", "2026-12-01T10:30:00+01:00"],
    ["no milliseconds", "2026-12-01T09:30:00Z"],
    ["29 February of a leap year", "2028-02-29T09:30:00Z"],
  ])("accepts a date with %s", async (_case, date) => {
    appointments.create.mockResolvedValue(anAppointment());

    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send({ ...validBody, date });

    expect(response.status).toBe(201);
  });

  it("accepts a reason of exactly 255 characters", async () => {
    appointments.create.mockResolvedValue(anAppointment());

    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send({ ...validBody, reason: "r".repeat(255) });

    expect(response.status).toBe(201);
  });

  it("answers 400 with every invalid field when the body is empty", async () => {
    const response = await api()
      .post("/appointments")
      .set(signedInAs())
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("patientId", "date"));
    expect(appointments.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the snake_case patient_id instead of patientId",
      { patientId: undefined, patient_id: 10 },
      "patientId",
    ],
    ["no patientId", { patientId: undefined }, "patientId"],
    ["a null patientId", { patientId: null }, "patientId"],
    ["a patientId sent as text", { patientId: "10" }, "patientId"],
    ["a patientId of 0", { patientId: 0 }, "patientId"],
    ["a negative patientId", { patientId: -1 }, "patientId"],
    ["a decimal patientId", { patientId: 1.5 }, "patientId"],
    [
      "a patientId past the integer column",
      { patientId: 2 ** 31 },
      "patientId",
    ],
    ["no date", { date: undefined }, "date"],
    ["a null date", { date: null }, "date"],
    ["a date that is a number", { date: 1796117400000 }, "date"],
    ["a date in words", { date: "next Monday" }, "date"],
    ["a date without a time", { date: "2026-12-01" }, "date"],
    ["a date without a time zone", { date: "2026-12-01T09:30:00" }, "date"],
    ["30 February", { date: "2026-02-30T09:30:00Z" }, "date"],
    ["the hour 25", { date: "2026-12-01T25:00:00Z" }, "date"],
    ["the year 0", { date: "0000-01-01T00:00:00Z" }, "date"],
    ["an empty reason", { reason: "" }, "reason"],
    ["a reason made only of spaces", { reason: "   " }, "reason"],
    ["a reason of 256 characters", { reason: "r".repeat(256) }, "reason"],
    ["a reason that is a number", { reason: 7 }, "reason"],
  ])(
    "answers 400 for %s, without saving anything",
    async (_case, change, field) => {
      const response = await api()
        .post("/appointments")
        .set(signedInAs())
        .send({ ...validBody, ...change });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(field));
      expect(appointments.create).not.toHaveBeenCalled();
    },
  );

  it("refuses a request without a token", async () => {
    const response = await api().post("/appointments").send(validBody);

    expect(response.status).toBe(401);
    expect(appointments.create).not.toHaveBeenCalled();
  });
});
