interface UserPayload {
  userId: number;
  sessionId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserPayload;
    }
  }
}
export {};
