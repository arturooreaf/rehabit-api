import { type Request, type Response } from "express";
import * as patientService from "./patient.service";
import { logger } from "../../common/logger";
import type { IdParams } from "../../common/id.schema";
import type {
  CreatePatientInput,
  UpdatePatientInput,
} from "./types/patient.types";

export async function getPatients(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const patients = await patientService.listPatients(ownerId);
    res.status(200).json(patients);
  } catch (error) {
    logger.error({ err: error }, "Server error");
    return res.status(500).json({ error: "Server error" });
  }
}

export async function getPatientById(req: Request<IdParams>, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    // Another owner's patient answers the same 404 as a missing one, so ids
    // cannot be probed to learn which patients exist.
    const patient = await patientService.getPatientById(id, ownerId);
    if (!patient) {
      return res.status(404).json({ error: "Patient not found" });
    }

    res.status(200).json(patient);
  } catch (error) {
    logger.error({ err: error }, "Error getting patient");
    res.status(500).json({ error: "Error getting patient" });
  }
}

export async function createPatient(
  req: Request<unknown, unknown, CreatePatientInput>,
  res: Response,
) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const newPatient = await patientService.createPatient(req.body, ownerId);
    res.status(201).json(newPatient);
  } catch (error) {
    logger.error({ err: error }, "Error creating patient");
    res.status(500).json({ error: "Error creating patient" });
  }
}

export async function updatePatient(
  req: Request<IdParams, unknown, UpdatePatientInput>,
  res: Response,
) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const patient = await patientService.updatePatient(
      req.params.id,
      ownerId,
      req.body,
    );
    if (!patient) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.status(200).json(patient);
  } catch (error) {
    logger.error({ err: error }, "Error updating patient");
    res.status(500).json({ error: "Error updating patient" });
  }
}

export async function deletePatient(req: Request<IdParams>, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const deleted = await patientService.deletePatient(req.params.id, ownerId);
    if (!deleted) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.status(204).send();
  } catch (error) {
    logger.error({ err: error }, "Error deleting patient");
    res.status(500).json({ error: "Error deleting patient" });
  }
}
