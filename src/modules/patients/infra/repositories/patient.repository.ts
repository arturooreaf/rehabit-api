import { pool } from "../../../../database/pool";
import { buildSetClause } from "../../../../database/set-clause";
import {
  Patient,
  CreatePatientInput,
  UpdatePatientInput,
} from "../../types/patient.types";

interface PatientRow {
  id: number;
  name: string;
  age: number;
  diagnosis: string | null;
  // Nullable in the table, but every query filters by owner_id, so a row
  // that reaches the mapper always has one.
  owner_id: number;
}

function toPatient(row: PatientRow): Patient {
  return {
    id: row.id,
    name: row.name,
    age: row.age,
    diagnosis: row.diagnosis,
    ownerId: row.owner_id,
  };
}

export async function getAll(ownerId: number): Promise<Patient[]> {
  const result = await pool.query<PatientRow>(
    `SELECT id, name, age, diagnosis, owner_id
     FROM patients
     WHERE owner_id = $1
     ORDER BY id`,
    [ownerId],
  );
  const patients: Patient[] = [];
  for (const row of result.rows) {
    patients.push(toPatient(row));
  }
  return patients;
}

export async function getById(
  id: number,
  ownerId: number,
): Promise<Patient | undefined> {
  const result = await pool.query<PatientRow>(
    `SELECT id, name, age, diagnosis, owner_id
     FROM patients
     WHERE id = $1 AND owner_id = $2`,
    [id, ownerId],
  );
  const foundRow = result.rows[0];
  if (!foundRow) {
    return undefined;
  }
  return toPatient(foundRow);
}

export async function create(
  input: CreatePatientInput,
  ownerId: number,
): Promise<Patient> {
  const result = await pool.query<PatientRow>(
    `INSERT INTO patients (name, age, diagnosis, owner_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, age, diagnosis, owner_id`,
    [input.name, input.age, input.diagnosis ?? null, ownerId],
  );
  const createdRow = result.rows[0];
  if (!createdRow) {
    throw new Error("INSERT INTO patients returned no row");
  }
  return toPatient(createdRow);
}

export async function update(
  id: number,
  ownerId: number,
  changes: UpdatePatientInput,
): Promise<Patient | undefined> {
  const setClause = buildSetClause(
    changes,
    { name: "name", age: "age", diagnosis: "diagnosis" },
    3,
  );
  if (!setClause) {
    return getById(id, ownerId);
  }
  const result = await pool.query<PatientRow>(
    `UPDATE patients
     SET ${setClause.sql}
     WHERE id = $1 AND owner_id = $2
     RETURNING id, name, age, diagnosis, owner_id`,
    [id, ownerId, ...setClause.values],
  );
  const updatedRow = result.rows[0];
  if (!updatedRow) {
    return undefined;
  }
  return toPatient(updatedRow);
}

export async function remove(id: number, ownerId: number): Promise<boolean> {
  const result = await pool.query(
    "DELETE FROM patients WHERE id = $1 AND owner_id = $2",
    [id, ownerId],
  );
  return (result.rowCount ?? 0) > 0;
}
