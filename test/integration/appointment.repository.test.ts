import * as appointmentRepository from "../../src/modules/appointments/infra/repositories/appointment.repository";
import {
  countRows,
  insertAppointment,
  insertPatient,
  insertUser,
  pgErrorCode,
  pool,
  resetDatabase,
} from "./db";

beforeEach(resetDatabase);
afterAll(() => pool.end());

// Laura owns Marta; Pablo is another physio with no patients of his own.
async function twoPhysiosAndLaurasPatient() {
  const laura = await insertUser();
  const pablo = await insertUser();
  const marta = await insertPatient(laura.id);
  return { laura, pablo, marta };
}

describe("appointmentRepository.create", () => {
  it("saves the appointment and returns it with a Date", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();

    const created = await appointmentRepository.create(
      {
        patientId: marta.id,
        date: "2026-12-01T09:30:00.000Z",
        reason: "First session",
      },
      laura.id,
    );

    expect(created).toMatchObject({
      patientId: marta.id,
      reason: "First session",
    });
    expect(created?.date).toBeInstanceOf(Date);
  });

  it("returns undefined for a patient that does not exist", async () => {
    const { laura } = await twoPhysiosAndLaurasPatient();

    const created = await appointmentRepository.create(
      { patientId: 12345, date: "2026-12-01T09:30:00.000Z" },
      laura.id,
    );

    expect(created).toBeUndefined();
    await expect(countRows("appointments")).resolves.toBe(0);
  });

  it("returns undefined and saves nothing for another owner's patient", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();

    const created = await appointmentRepository.create(
      { patientId: marta.id, date: "2026-12-01T09:30:00.000Z" },
      pablo.id,
    );

    expect(created).toBeUndefined();
    await expect(countRows("appointments")).resolves.toBe(0);
  });

  it("returns undefined and saves nothing without a patientId", async () => {
    const { laura } = await twoPhysiosAndLaurasPatient();

    const created = await appointmentRepository.create(
      {
        patientId: undefined as unknown as number,
        date: "2026-12-01T09:30:00.000Z",
      },
      laura.id,
    );

    expect(created).toBeUndefined();
    await expect(countRows("appointments")).resolves.toBe(0);
  });

  it("rejects an appointment without a date (NOT NULL)", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();

    const code = await pgErrorCode(
      appointmentRepository.create(
        { patientId: marta.id, date: undefined as unknown as string },
        laura.id,
      ),
    );

    expect(code).toBe("23502"); // not_null_violation
  });
});

describe("appointmentRepository.getAll and getById", () => {
  it("lists only the owner's appointments, ordered by id", async () => {
    const { laura, pablo, marta } = await twoPhysiosAndLaurasPatient();
    const jorge = await insertPatient(pablo.id, { name: "Jorge Ruiz" });
    const first = await insertAppointment(marta.id, "2026-12-08T09:30:00.000Z");
    await insertAppointment(jorge.id);
    const second = await insertAppointment(
      marta.id,
      "2026-12-01T09:30:00.000Z",
    );

    const result = await appointmentRepository.getAll(laura.id);

    expect(result.map((a) => a.id)).toEqual([first.id, second.id]);
  });

  it("lists nothing for an owner whose patients have no appointments", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    await insertAppointment(marta.id);

    await expect(appointmentRepository.getAll(pablo.id)).resolves.toEqual([]);
  });

  it("finds one appointment by id, or undefined", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.getById(appointment.id, laura.id),
    ).resolves.toEqual({
      id: appointment.id,
      patientId: marta.id,
      date: appointment.date,
      reason: appointment.reason,
    });
    await expect(
      appointmentRepository.getById(12345, laura.id),
    ).resolves.toBeUndefined();
  });

  it("returns undefined for another owner's appointment", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.getById(appointment.id, pablo.id),
    ).resolves.toBeUndefined();
  });
});

describe("appointmentRepository.update", () => {
  it("changes only the reason and keeps the date", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    const updated = await appointmentRepository.update(
      appointment.id,
      laura.id,
      { reason: "Follow-up" },
    );

    expect(updated?.reason).toBe("Follow-up");
    expect(updated?.date).toEqual(appointment.date);
  });

  it("clears the reason when it receives null", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    const updated = await appointmentRepository.update(
      appointment.id,
      laura.id,
      { reason: null },
    );

    expect(updated).toEqual({
      id: appointment.id,
      patientId: marta.id,
      date: appointment.date,
      reason: null,
    });
  });

  it("returns the appointment unchanged when it receives no changes", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.update(appointment.id, laura.id, {}),
    ).resolves.toMatchObject({
      id: appointment.id,
      reason: appointment.reason,
    });
  });

  it("returns undefined for an id that does not exist", async () => {
    const { laura } = await twoPhysiosAndLaurasPatient();

    await expect(
      appointmentRepository.update(12345, laura.id, { reason: "x" }),
    ).resolves.toBeUndefined();
  });

  it("does not let another owner clear the reason with null", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    const updated = await appointmentRepository.update(
      appointment.id,
      pablo.id,
      { reason: null },
    );

    expect(updated).toBeUndefined();
    const saved = await pool.query(
      "SELECT reason FROM appointments WHERE id = $1",
      [appointment.id],
    );
    expect(saved.rows[0].reason).toBe(appointment.reason);
  });

  it("answers undefined to another owner who sends no changes", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.update(appointment.id, pablo.id, {}),
    ).resolves.toBeUndefined();
  });

  it("does not touch another owner's appointment", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    const updated = await appointmentRepository.update(
      appointment.id,
      pablo.id,
      { reason: "Changed by Pablo" },
    );

    expect(updated).toBeUndefined();
    const saved = await pool.query(
      "SELECT reason FROM appointments WHERE id = $1",
      [appointment.id],
    );
    expect(saved.rows[0].reason).toBe(appointment.reason);
  });
});

describe("appointmentRepository.remove", () => {
  it("answers true when it deletes and false when there was nothing", async () => {
    const { laura, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.remove(appointment.id, laura.id),
    ).resolves.toBe(true);
    await expect(
      appointmentRepository.remove(appointment.id, laura.id),
    ).resolves.toBe(false);
  });

  it("answers false and keeps another owner's appointment", async () => {
    const { pablo, marta } = await twoPhysiosAndLaurasPatient();
    const appointment = await insertAppointment(marta.id);

    await expect(
      appointmentRepository.remove(appointment.id, pablo.id),
    ).resolves.toBe(false);
    await expect(countRows("appointments")).resolves.toBe(1);
  });
});
