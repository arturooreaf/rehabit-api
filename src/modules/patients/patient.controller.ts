import { type Request, type Response } from "express";
import * as patientService from "./patient.service";
import { logger } from "../../common/logger";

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

export async function getPatientById(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Id must be a number" });
    }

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

export async function createPatient(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const { name, age, diagnosis } = req.body;
    const newPatient = await patientService.createPatient(
      {
        name,
        age,
        diagnosis,
      },
      ownerId,
    );
    res.status(201).json(newPatient);
  } catch (error) {
    logger.error({ err: error }, "Error creating patient");
    res.status(500).json({ error: "Error creating patient" });
  }
}

export async function updatePatient(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Id must be a number" });
    }

    const { name, age, diagnosis } = req.body;
    const patient = await patientService.updatePatient(id, ownerId, {
      name,
      age,
      diagnosis,
    });
    if (!patient) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.status(200).json(patient);
  } catch (error) {
    logger.error({ err: error }, "Error updating patient");
    res.status(500).json({ error: "Error updating patient" });
  }
}

export async function deletePatient(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      return res.status(400).json({ error: "Id must be a number" });
    }
    const deleted = await patientService.deletePatient(id, ownerId);
    if (!deleted) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.status(204).send();
  } catch (error) {
    logger.error({ err: error }, "Error deleting patient");
    res.status(500).json({ error: "Error deleting patient" });
  }
}
