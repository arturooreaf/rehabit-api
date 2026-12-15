import { Router } from "express";
import * as patientController from "./patient.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { idParamsSchema } from "../../common/id.schema";
import { createPatientSchema, updatePatientSchema } from "./patient.schemas";
const router = Router();
router.use(authMiddleware);
router.get("/", patientController.getPatients);
router.get(
  "/:id",
  validate({ params: idParamsSchema }),
  patientController.getPatientById,
);
router.post(
  "/",
  validate({ body: createPatientSchema }),
  patientController.createPatient,
);
router.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updatePatientSchema }),
  patientController.updatePatient,
);
router.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  patientController.deletePatient,
);

export default router;
