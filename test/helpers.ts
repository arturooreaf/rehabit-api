import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { env } from "../src/common/config/env";
import { DOCTOR_ID } from "./builders";

export { DOCTOR_ID, OTHER_DOCTOR_ID } from "./builders";

export const api = () => request(app);

export function tokenFor(userId: number = DOCTOR_ID): string {
  return jwt.sign({ userId }, env.JWT_SECRET, { expiresIn: "1h" });
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export const signedInAs = (userId: number = DOCTOR_ID) =>
  bearer(tokenFor(userId));

export function expiredTokenFor(userId: number = DOCTOR_ID): string {
  const anHourAgo = Math.floor(Date.now() / 1000) - 3600;
  return jwt.sign({ userId, exp: anHourAgo }, env.JWT_SECRET);
}

export function tokenSignedWithAnotherSecret(userId: number = DOCTOR_ID) {
  return jwt.sign({ userId }, "not-the-api-secret", { expiresIn: "1h" });
}

export function invalidInputAt(...paths: string[]) {
  return {
    code: "invalid_input",
    message: "Invalid input",
    details: paths.map((path) => ({ path, message: expect.any(String) })),
  };
}
