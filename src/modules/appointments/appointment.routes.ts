import { Router } from "express";
import * as appointmentController from "./appointment.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { idParamsSchema } from "../../common/id.schema";
import {
  createAppointmentSchema,
  updateAppointmentSchema,
} from "./appointment.schemas";
const router = Router();
router.use(authMiddleware);
router.get("/", appointmentController.getAppointments); //GET  /appointments
router.get(
  "/:id",
  validate({ params: idParamsSchema }),
  appointmentController.getAppointmentById,
); // GET /appointments/:id
router.post(
  "/",
  validate({ body: createAppointmentSchema }),
  appointmentController.createAppointment,
); // POST  /appointments/
router.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updateAppointmentSchema }),
  appointmentController.updateAppointment,
); //PATCH  /appointments/:id
router.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  appointmentController.deleteAppointment,
); //DELETE /appointments/:id

export default router;
