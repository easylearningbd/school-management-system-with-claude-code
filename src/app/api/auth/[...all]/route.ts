// Better Auth HTTP handler (sign-in, sign-up, sign-out, session): PRD §3
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
