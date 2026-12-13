import "server-only";
import { isAPIError } from "better-auth/api";

// Logs an unexpected failure of a server action. Only the error's kind is
// written: class, status and code, plus Better Auth's own message, which
// never holds user data. Other messages are left out, because Prisma puts the
// query's values in its messages (names, phone numbers, session tokens).
export function logActionError(action: string, error: unknown): void {
  console.error(`[action] ${action} failed:`, describeError(error));
}

function describeError(error: unknown): Record<string, unknown> {
  if (isAPIError(error)) {
    return {
      name: "APIError",
      status: error.status,
      code: error.body?.code,
      message: error.body?.message,
    };
  }
  if (error instanceof Error) {
    const code: unknown = (error as { code?: unknown }).code;
    return { name: error.name, code };
  }
  return { type: typeof error };
}
