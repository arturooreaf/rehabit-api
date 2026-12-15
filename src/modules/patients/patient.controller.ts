import { type Request, type Response } from "express";
import * as patientService from "./patient.service";
import { sendError } from "../../common/http/errors";
import type { IdParams } from "../../common/id.schema";
import type {
  CreatePatientInput,
  UpdatePatientInput,
} from "./types/patient.types";

export async function getPatients(req: Request, res: Response) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const patients = await patientService.listPatients(ownerId);
  res.status(200).json(patients);
}

export async function getPatientById(req: Request<IdParams>, res: Response) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }

  // Another owner's patient answers the same 404 as a missing one, so ids
  // cannot be probed to learn which patients exist.
  const result = await patientService.getPatientById(req.params.id, ownerId);
  if (result.outcome === "not_found") {
    return sendError(res, 404, "patient_not_found", "Patient not found");
  }
  res.status(200).json(result.patient);
}

export async function createPatient(
  req: Request<unknown, unknown, CreatePatientInput>,
  res: Response,
) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const newPatient = await patientService.createPatient(req.body, ownerId);
  res.status(201).json(newPatient);
}

export async function updatePatient(
  req: Request<IdParams, unknown, UpdatePatientInput>,
  res: Response,
) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }

  const result = await patientService.updatePatient(
    req.params.id,
    ownerId,
    req.body,
  );
  if (result.outcome === "not_found") {
    return sendError(res, 404, "patient_not_found", "Patient not found");
  }
  res.status(200).json(result.patient);
}

export async function deletePatient(req: Request<IdParams>, res: Response) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }

  const result = await patientService.deletePatient(req.params.id, ownerId);
  if (result.outcome === "not_found") {
    return sendError(res, 404, "patient_not_found", "Patient not found");
  }
  res.status(204).send();
}
