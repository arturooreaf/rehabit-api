interface UserPayload {
  userId: number;
  sessionId?: string;
}

declare global {
  namespace Express {
    interface Request {
      // Only routes behind authMiddleware have it; read it with requireUserId.
      user?: UserPayload;
    }
  }
}
export {};
