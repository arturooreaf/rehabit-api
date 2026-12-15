import * as patientData from "./infra/repositories/patient.repository";
import { logger } from "../../common/logger";
import {
  Patient,
  CreatePatientInput,
  DeletePatientResult,
  GetPatientResult,
  UpdatePatientInput,
  UpdatePatientResult,
} from "./types/patient.types";

export async function listPatients(owner_Id: number): Promise<Patient[]> {
  const patients = await patientData.getAll(owner_Id);
  logger.info({ ownerId: owner_Id }, "Patients listed");
  return patients;
}

export async function getPatientById(
  id: number,
  ownerId: number,
): Promise<GetPatientResult> {
  const patient = await patientData.getById(id, ownerId);
  if (!patient) {
    logger.debug({ patientId: id, ownerId }, "Patient not found");
    return { outcome: "not_found" };
  }
  logger.debug({ patientId: id }, "Patient retrieved");
  return { outcome: "found", patient };
}

export async function createPatient(
  data: CreatePatientInput,
  ownerId: number,
): Promise<Patient> {
  const patient = await patientData.create(data, ownerId);
  logger.info({ patientId: patient.id, ownerId }, "Patient created");
  return patient;
}

export async function updatePatient(
  id: number,
  ownerId: number,
  data: UpdatePatientInput,
): Promise<UpdatePatientResult> {
  const patient = await patientData.update(id, ownerId, data);
  if (!patient) {
    logger.warn(
      { patientId: id, ownerId },
      "Update failed: patient not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info({ patientId: id, fields: Object.keys(data) }, "Patient updated");
  return { outcome: "updated", patient };
}

export async function deletePatient(
  id: number,
  ownerId: number,
): Promise<DeletePatientResult> {
  const deleted = await patientData.remove(id, ownerId);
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
