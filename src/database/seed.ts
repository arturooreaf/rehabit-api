import { fakerES as faker } from "@faker-js/faker";
import { logger } from "../common/logger";
import { pool } from "./pool";

async function seedPatients(): Promise<void> {
  const ownerEmail = process.argv[2];
  if (!ownerEmail) {
    throw new Error("Usage: npm run seed -- <owner email>");
  }

  const ownerResult = await pool.query(
    "SELECT id FROM users WHERE email = $1",
    [ownerEmail],
  );
  if (ownerResult.rowCount === 0) {
    throw new Error("No user found with that email");
  }
  const ownerId: number = ownerResult.rows[0].id;

  const diagnoses = [
    "Low back pain",
    "Cervical pain",
    "Rotator cuff tendinopathy",
    "Ankle sprain",
    "Patellar tendinitis",
    "Knee osteoarthritis",
    "Plantar fasciitis",
    "ACL reconstruction rehab",
    "Carpal tunnel syndrome",
    "Lateral epicondylitis",
  ];
  const patientCount = 20;

  for (let i = 1; i <= patientCount; i++) {
    await pool.query(
      "INSERT INTO patients (name, age, diagnosis, owner_id) VALUES ($1, $2, $3, $4)",
      [
        `${faker.person.firstName()} ${faker.person.lastName()}`,
        faker.number.int({ min: 18, max: 85 }),
        faker.helpers.arrayElement(diagnoses),
        ownerId,
      ],
    );
  }

  logger.info({ ownerId, count: patientCount }, "Demo patients created");
}

seedPatients()
  .catch((err: unknown) => {
    logger.error({ err }, "Seed failed");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
