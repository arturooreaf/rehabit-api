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
router.get("/", appointmentController.getAppointments);
router.get(
  "/:id",
  validate({ params: idParamsSchema }),
  appointmentController.getAppointmentById,
);
router.post(
  "/",
  validate({ body: createAppointmentSchema }),
  appointmentController.createAppointment,
);
router.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updateAppointmentSchema }),
  appointmentController.updateAppointment,
);
router.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  appointmentController.deleteAppointment,
);

export default router;
