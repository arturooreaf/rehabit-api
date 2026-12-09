import { pool } from "../../../../database/pool";
import { CreateSessionInput, Session } from "../../types/session.types";

interface SessionRow {
  id: string;
  user_id: number;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  last_used_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    userId: row.user_id,
    refreshTokenHash: row.refresh_token_hash,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function create(newSession: CreateSessionInput): Promise<Session> {
  const result = await pool.query<SessionRow>(
    "INSERT INTO sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id, user_id, refresh_token_hash, expires_at, revoked_at, last_used_at, created_at, updated_at",
    [newSession.userId, newSession.refreshTokenHash, newSession.expiresAt],
  );
  const createdRow = result.rows[0];
  if (!createdRow) {
    throw new Error("INSERT INTO sessions returned no row");
  }
  return toSession(createdRow);
}
