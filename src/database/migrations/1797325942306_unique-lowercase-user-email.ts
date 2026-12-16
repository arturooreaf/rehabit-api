import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email))");
  pgm.sql("ALTER TABLE users DROP CONSTRAINT users_email_key");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email)");
  pgm.sql("DROP INDEX users_email_lower_key");
}
