import { pool } from "../../../../database/pool";
import { CreateUserInput, User } from "../../types/user.types";

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  name: string;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    name: row.name,
  };
}

// lower(email) matches the unique index, and finds accounts stored with
// capitals before emails were lowercased on the way in.
export async function findByEmail(email: string): Promise<User | undefined> {
  const result = await pool.query<UserRow>(
    `SELECT id, email, password_hash, name
     FROM users
     WHERE lower(email) = lower($1)`,
    [email],
  );
  const foundRow = result.rows[0];
  if (!foundRow) {
    return undefined;
  }
  return toUser(foundRow);
}

export async function create(input: CreateUserInput): Promise<User> {
  const result = await pool.query<UserRow>(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING id, email, password_hash, name`,
    [input.email, input.passwordHash, input.name],
  );
  const createdRow = result.rows[0];
  if (!createdRow) {
    throw new Error("INSERT INTO users returned no row");
  }
  return toUser(createdRow);
}
