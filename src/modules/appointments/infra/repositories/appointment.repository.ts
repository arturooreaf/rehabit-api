import { pool } from "../../../../database/pool";
import {
  Appointment,
  CreateAppointment,
  UpdateAppointment,
} from "../../types/appointment.types";

// Appointments have no owner column: ownership comes from their patient, so
// every query reaches patients.owner_id through the patient_id join.

export async function getAll(ownerId: number): Promise<Appointment[]> {
  const result = await pool.query(
    `SELECT a.id, a.patient_id, a.date, a.reason
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE p.owner_id = $1
     ORDER BY a.id`,
    [ownerId],
  );
  return result.rows as Appointment[];
}

export async function getById(
  id: number,
  ownerId: number,
): Promise<Appointment | undefined> {
  const result = await pool.query(
    `SELECT a.id, a.patient_id, a.date, a.reason
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE a.id = $1 AND p.owner_id = $2`,
    [id, ownerId],
  );
  return result.rows[0] as Appointment | undefined;
}

// Returns undefined when the patient is missing or belongs to someone else.
// Checking and inserting in one statement leaves no gap for the patient to
// change owner in between.
export async function create(
  data: CreateAppointment,
  ownerId: number,
): Promise<Appointment | undefined> {
  const result = await pool.query(
    `INSERT INTO appointments (patient_id, date, reason)
     SELECT p.id, $2, $3
     FROM patients p
     WHERE p.id = $1 AND p.owner_id = $4
     RETURNING id, patient_id, date, reason`,
    [data.patient_id, data.date, data.reason, ownerId],
  );
  return result.rows[0] as Appointment | undefined;
}

export async function update(
  id: number,
  ownerId: number,
  data: UpdateAppointment,
): Promise<Appointment | undefined> {
  const result = await pool.query(
    `UPDATE appointments a
     SET date = COALESCE($3, a.date),
         reason = COALESCE($4, a.reason)
     FROM patients p
     WHERE a.id = $1 AND p.id = a.patient_id AND p.owner_id = $2
     RETURNING a.id, a.patient_id, a.date, a.reason`,
    [id, ownerId, data.date ?? null, data.reason ?? null],
  );
  return result.rows[0] as Appointment | undefined;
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
