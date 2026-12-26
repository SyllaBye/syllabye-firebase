import { defineSecret } from "firebase-functions/params";

export const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

export const AWS_ACCESS_KEY_ID = defineSecret("AWS_ACCESS_KEY_ID")
export const AWS_SECRET_ACCESS_KEY = defineSecret("AWS_SECRET_ACCESS_KEY")
