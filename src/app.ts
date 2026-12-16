import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import patientRoutes from "./modules/patients/patient.routes";
import appointmentRoutes from "./modules/appointments/appointment.routes";
import requestLogger from "./common/middlewares/logger.middleware";
import errorHandler from "./common/middlewares/error.middleware";
import { routeNotFound } from "./common/middlewares/notFound.middleware";
import authRoutes from "./modules/auth/auth.routes";
import { generalLimiter } from "./common/middlewares/rateLimit.middleware";
import { corsMiddleware } from "./common/middlewares/cors.middleware";
import emailRoutes from "./modules/email/email.routes";
import swaggerUi from "swagger-ui-express";
import { readFileSync } from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { env } from "./common/config/env";
const app = express();
app.set("trust proxy", env.TRUST_PROXY);
app.disable("x-powered-by");

app.use(requestLogger);

const openapiPath = path.join(__dirname, "../docs/openapi.yaml");
const openapiDocument = YAML.parse(readFileSync(openapiPath, "utf8"));
app.use(
  "/docs",
  helmet({
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: null,
      },
    },
  }),
  swaggerUi.serve,
  swaggerUi.setup(openapiDocument),
);

app.use(helmet());
app.use(corsMiddleware);
app.use(express.json());
app.use(cookieParser());
app.use(generalLimiter);
app.get("/", (_req, res) => {
  res.send("Welcome to Rehabit API");
});
app.use("/patients", patientRoutes);
app.use("/appointments", appointmentRoutes);
app.use("/auth", authRoutes);
app.use("/emails", emailRoutes);
app.use(routeNotFound);
app.use(errorHandler);

export default app;
