import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

// "Laura@example.com" and "laura@example.com" reach the same inbox, so they
// must be one account. If two existing rows differ only in case, creating the
// index fails and the whole migration rolls back without touching any data:
// those accounts have to be merged by hand first.
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email))");
  // The case-insensitive index already rejects every duplicate the plain
  // constraint did, so keeping both would only cost a second index.
  pgm.sql("ALTER TABLE users DROP CONSTRAINT users_email_key");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email)");
  pgm.sql("DROP INDEX users_email_lower_key");
}
