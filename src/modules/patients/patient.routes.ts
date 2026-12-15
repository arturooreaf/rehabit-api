import { Router } from "express";
import * as patientController from "./patient.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { idParamsSchema } from "../../common/id.schema";
import { createPatientSchema, updatePatientSchema } from "./patient.schemas";
const router = Router();
router.use(authMiddleware);
router.get("/", patientController.getPatients); // GET    /patients
router.get(
  "/:id",
  validate({ params: idParamsSchema }),
  patientController.getPatientById,
); // GET    /patients/:id
router.post(
  "/",
  validate({ body: createPatientSchema }),
  patientController.createPatient,
); // POST   /patients
router.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updatePatientSchema }),
  patientController.updatePatient,
); // PATCH  /patients/:id
router.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  patientController.deletePatient,
); // DELETE /patients/:id

export default router;
