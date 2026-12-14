import { pool } from "../../../../database/pool";
import {
  Patient,
  CreatePatientInput,
  UpdatePatientInput,
} from "../../types/patient.types";

export async function getAll(ownerId: number): Promise<Patient[]> {
  const result = await pool.query(
    `SELECT id, name, age, diagnosis, owner_id
     FROM patients
     WHERE owner_id = $1
     ORDER BY id`,
    [ownerId],
  );
  return result.rows as Patient[];
}

export async function getById(
  id: number,
  ownerId: number,
): Promise<Patient | undefined> {
  const result = await pool.query(
    `SELECT id, name, age, diagnosis, owner_id
     FROM patients
     WHERE id = $1 AND owner_id = $2`,
    [id, ownerId],
  );
  return result.rows[0] as Patient | undefined;
}

export async function create(
  data: CreatePatientInput,
  ownerId: number,
): Promise<Patient> {
  const result = await pool.query(
    "INSERT INTO patients (name, age, diagnosis, owner_id) VALUES ($1, $2, $3, $4) RETURNING id, name, age, diagnosis, owner_id",
    [data.name, data.age, data.diagnosis, ownerId],
  );
  return result.rows[0] as Patient;
}

export async function update(
  id: number,
  ownerId: number,
  data: UpdatePatientInput,
): Promise<Patient | undefined> {
  const result = await pool.query(
    `UPDATE patients
     SET name = COALESCE($3, name),
         age = COALESCE($4, age),
         diagnosis = COALESCE($5, diagnosis)
     WHERE id = $1 AND owner_id = $2
     RETURNING id, name, age, diagnosis`,
    [id, ownerId, data.name ?? null, data.age ?? null, data.diagnosis ?? null],
  );
  return result.rows[0] as Patient | undefined;
}

export async function remove(id: number, ownerId: number): Promise<boolean> {
  const result = await pool.query(
    "DELETE FROM patients WHERE id = $1 AND owner_id = $2",
    [id, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}
