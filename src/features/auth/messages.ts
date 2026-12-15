// What the sign-in and register forms say for each server answer.
// Wrong credentials and a wrong portal share one message on purpose: the
// server answers both the same way, so nobody learns a password was right.

export const AUTH_MESSAGES = {
  invalidCredentials: "Invalid email or password",
  invalidCredentialsHint: "Check both and try again.",
  tooManyAttempts: "Too many attempts. Please try again later.",
  emailTaken: "An account with this email already exists",
  // BR-P6: an inactive student's right password. Said plainly, as only the
  // owner of the password ever sees it.
  accountInactive:
    "Your account is inactive. Please contact the school office.",
  signInFailed: "We couldn't sign you in. Please try again.",
  registerFailed: "We couldn't create your account. Please try again.",
} as const;

/** The parts of a Better Auth client error the forms look at. */
export type AuthErrorLike = {
  status?: number;
  code?: string;
  message?: string;
};

export type SignInProblem =
  | "invalid-credentials"
  | "account-inactive"
  | "too-many-attempts"
  | "unexpected";

/** The code the server gives an inactive student's sign-in (BR-P6). */
export const ACCOUNT_INACTIVE_CODE = "ACCOUNT_INACTIVE";

export function signInProblem(error: AuthErrorLike): SignInProblem {
  if (error.status === 429) return "too-many-attempts";
  if (error.code === ACCOUNT_INACTIVE_CODE) return "account-inactive";
  // 401: wrong email, username, password or portal. 400: the request failed
  // validation on the server (a username that can't exist, say), which tells
  // nothing more than a wrong one.
  if (error.status === 401 || error.status === 400)
    return "invalid-credentials";
  return "unexpected";
}

export type RegisterProblem =
  "email-taken" | "too-many-attempts" | "invalid" | "unexpected";

const EMAIL_TAKEN_CODES: readonly string[] = [
  "USER_ALREADY_EXISTS",
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
];

export function registerProblem(error: AuthErrorLike): RegisterProblem {
  if (error.status === 429) return "too-many-attempts";
  if (error.code && EMAIL_TAKEN_CODES.includes(error.code))
    return "email-taken";
  if (error.status === 400) return "invalid";
  return "unexpected";
}
