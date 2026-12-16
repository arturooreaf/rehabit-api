import { pool } from "../../../../database/pool";
import { CreateSessionInput, Session } from "../../types/session.types";

interface SessionRow {
  id: string;
  user_id: number;
  refresh_token_hash: string;
  previous_refresh_token_hash: string | null;
  rotated_at: Date | null;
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
    previousRefreshTokenHash: row.previous_refresh_token_hash,
    rotatedAt: row.rotated_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function create(newSession: CreateSessionInput): Promise<Session> {
  const result = await pool.query<SessionRow>(
    `INSERT INTO sessions (user_id, refresh_token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id, user_id, refresh_token_hash, previous_refresh_token_hash,
              rotated_at, expires_at,
              revoked_at, last_used_at, created_at, updated_at`,
    [newSession.userId, newSession.refreshTokenHash, newSession.expiresAt],
  );
  const createdRow = result.rows[0];
  if (!createdRow) {
    throw new Error("INSERT INTO sessions returned no row");
  }
  return toSession(createdRow);
}

export async function findById(
  sessionId: string,
): Promise<Session | undefined> {
  const result = await pool.query<SessionRow>(
    `SELECT id, user_id, refresh_token_hash, previous_refresh_token_hash,
            rotated_at, expires_at,
            revoked_at, last_used_at, created_at, updated_at
     FROM sessions
     WHERE id = $1`,
    [sessionId],
  );
  const foundRow = result.rows[0];
  if (!foundRow) {
    return undefined;
  }
  return toSession(foundRow);
}

export async function rotate(
  sessionId: string,
  oldRefreshTokenHash: string,
  newRefreshTokenHash: string,
): Promise<Session | undefined> {
  const result = await pool.query<SessionRow>(
    `UPDATE sessions
     SET previous_refresh_token_hash = refresh_token_hash,
         refresh_token_hash = $3,
         rotated_at = now(),
         last_used_at = now(),
         updated_at = now()
     WHERE id = $1
       AND refresh_token_hash = $2
       AND revoked_at IS NULL
       AND expires_at > now()
     RETURNING id, user_id, refresh_token_hash, previous_refresh_token_hash,
              rotated_at, expires_at,
              revoked_at, last_used_at, created_at, updated_at`,
    [sessionId, oldRefreshTokenHash, newRefreshTokenHash],
  );
  const rotatedRow = result.rows[0];
  if (!rotatedRow) {
    return undefined;
  }
  return toSession(rotatedRow);
}

export async function revoke(sessionId: string): Promise<void> {
  await pool.query(
    `UPDATE sessions
     SET revoked_at = now(),
         updated_at = now()
     WHERE id = $1
       AND revoked_at IS NULL`,
    [sessionId],
  );
}
