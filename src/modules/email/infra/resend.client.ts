import { Resend } from "resend";
import { env } from "../../../common/config/env";

export const resendClient = new Resend(env.RESEND_API_KEY);
