import type { z } from "zod";
import type { loginSchema, registerSchema } from "../auth.schemas";

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
}

export type RegisterUserInput = z.infer<typeof registerSchema>;

export interface CreateUserInput {
  email: string;
  password_hash: string;
  name: string;
}
export interface UserView {
  id: number;
  email: string;
  name: string;
}
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterResult =
  { outcome: "registered"; user: UserView } | { outcome: "email_taken" };

export type LoginResult =
  | {
      outcome: "logged_in";
      token: string;
      refreshToken: string;
      user: UserView;
    }
  | { outcome: "invalid_credentials" };

export type RefreshResult =
  | { outcome: "refreshed"; token: string; refreshToken: string }
  | { outcome: "invalid" };
