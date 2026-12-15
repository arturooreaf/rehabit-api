import { pool } from "../../../../database/pool";
import { buildSetClause } from "../../../../database/set-clause";
import {
  Appointment,
  CreateAppointmentInput,
  UpdateAppointmentInput,
} from "../../types/appointment.types";

// Appointments have no owner column: ownership comes from their patient, so
// every query reaches patients.owner_id through the patient_id join.

interface AppointmentRow {
  id: number;
  patient_id: number;
  date: Date;
  reason: string | null;
}

function toAppointment(row: AppointmentRow): Appointment {
  return {
    id: row.id,
    patientId: row.patient_id,
    date: row.date,
    reason: row.reason,
  };
}

export async function getAll(ownerId: number): Promise<Appointment[]> {
  const result = await pool.query<AppointmentRow>(
    `SELECT a.id, a.patient_id, a.date, a.reason
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE p.owner_id = $1
     ORDER BY a.id`,
    [ownerId],
  );
  const appointments: Appointment[] = [];
  for (const row of result.rows) {
    appointments.push(toAppointment(row));
  }
  return appointments;
}

export async function getById(
  id: number,
  ownerId: number,
): Promise<Appointment | undefined> {
  const result = await pool.query<AppointmentRow>(
    `SELECT a.id, a.patient_id, a.date, a.reason
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE a.id = $1 AND p.owner_id = $2`,
    [id, ownerId],
  );
  const foundRow = result.rows[0];
  if (!foundRow) {
    return undefined;
  }
  return toAppointment(foundRow);
}

// Returns undefined when the patient is missing or belongs to someone else.
// Checking and inserting in one statement leaves no gap for the patient to
// change owner in between.
export async function create(
  input: CreateAppointmentInput,
  ownerId: number,
): Promise<Appointment | undefined> {
  const result = await pool.query<AppointmentRow>(
    `INSERT INTO appointments (patient_id, date, reason)
     SELECT p.id, $2, $3
     FROM patients p
     WHERE p.id = $1 AND p.owner_id = $4
     RETURNING id, patient_id, date, reason`,
    [input.patientId, input.date, input.reason ?? null, ownerId],
  );
  const createdRow = result.rows[0];
  if (!createdRow) {
    return undefined;
  }
  return toAppointment(createdRow);
}

export async function update(
  id: number,
  ownerId: number,
  changes: UpdateAppointmentInput,
): Promise<Appointment | undefined> {
  const setClause = buildSetClause(
    changes,
    { date: "date", reason: "reason" },
    3,
  );
  if (!setClause) {
    return getById(id, ownerId);
  }
  const result = await pool.query<AppointmentRow>(
    `UPDATE appointments a
     SET ${setClause.sql}
     FROM patients p
     WHERE a.id = $1 AND p.id = a.patient_id AND p.owner_id = $2
     RETURNING a.id, a.patient_id, a.date, a.reason`,
    [id, ownerId, ...setClause.values],
  );
  const updatedRow = result.rows[0];
  if (!updatedRow) {
    return undefined;
  }
  return toAppointment(updatedRow);
}

export async function remove(id: number, ownerId: number): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM appointments a
     USING patients p
     WHERE a.id = $1 AND p.id = a.patient_id AND p.owner_id = $2`,
    [id, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}
