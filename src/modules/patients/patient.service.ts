import * as patientRepository from "./infra/repositories/patient.repository";
import { logger } from "../../common/logger";
import {
  Patient,
  CreatePatientInput,
  DeletePatientResult,
  GetPatientResult,
  UpdatePatientInput,
  UpdatePatientResult,
} from "./types/patient.types";

export async function listPatients(ownerId: number): Promise<Patient[]> {
  const patients = await patientRepository.getAll(ownerId);
  logger.info({ ownerId }, "Patients listed");
  return patients;
}

export async function getPatientById(
  id: number,
  ownerId: number,
): Promise<GetPatientResult> {
  const patient = await patientRepository.getById(id, ownerId);
  if (!patient) {
    logger.debug({ patientId: id, ownerId }, "Patient not found");
    return { outcome: "not_found" };
  }
  logger.debug({ patientId: id }, "Patient retrieved");
  return { outcome: "found", patient };
}

export async function createPatient(
  input: CreatePatientInput,
  ownerId: number,
): Promise<Patient> {
  const patient = await patientRepository.create(input, ownerId);
  logger.info({ patientId: patient.id, ownerId }, "Patient created");
  return patient;
}

export async function updatePatient(
  id: number,
  ownerId: number,
  input: UpdatePatientInput,
): Promise<UpdatePatientResult> {
  const patient = await patientRepository.update(id, ownerId, input);
  if (!patient) {
    logger.warn(
      { patientId: id, ownerId },
      "Update failed: patient not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info({ patientId: id, fields: Object.keys(input) }, "Patient updated");
  return { outcome: "updated", patient };
}

export async function deletePatient(
  id: number,
  ownerId: number,
): Promise<DeletePatientResult> {
  const deleted = await patientRepository.remove(id, ownerId);
  if (!deleted) {
    logger.warn(
      { patientId: id, ownerId },
      "Delete failed: patient not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info({ patientId: id }, "Patient deleted");
  return { outcome: "deleted" };
}
