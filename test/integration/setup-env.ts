import { randomBytes } from "node:crypto";
import dotenv from "dotenv";

dotenv.config({ path: ".env.test", quiet: true });

Object.assign(process.env, {
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  JWT_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5173",
  RESEND_API_KEY: `re_test_${randomBytes(8).toString("hex")}`,
  RESEND_FROM: "Rehabit Test <no-reply@example.com>",
});

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error(
    "Integration tests need DATABASE_URL (in .env.test) pointing to a *_test database",
  );
}

const databaseName = new URL(url).pathname.slice(1);
if (!databaseName.endsWith("_test")) {
  throw new Error(
    `Refusing to run integration tests against "${databaseName}": the database name must end in _test`,
  );
}
