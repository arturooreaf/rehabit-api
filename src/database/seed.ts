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

  for (let i = 1; i <= 10; i++) {
    await pool.query(
      "INSERT INTO patients (name, age, diagnosis, owner_id) VALUES ($1, $2, $3, $4)",
      [`Demo Patient ${i}`, 30 + i, "Low back pain", ownerId],
    );
  }

  logger.info({ ownerId, count: 10 }, "Demo patients created");
}

seedPatients()
  .catch((err: unknown) => {
    logger.error({ err }, "Seed failed");
    process.exitCode = 1;
  })
  // Without closing the pool, Node keeps the connections open and the script never exits.
  .finally(() => pool.end());
