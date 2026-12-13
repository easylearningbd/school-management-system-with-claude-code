// What the sign-in and register forms say for each server answer.
// Wrong credentials and a wrong portal share one message on purpose: the
// server answers both the same way, so nobody learns a password was right.

export const AUTH_MESSAGES = {
  invalidCredentials: "Invalid email or password",
  invalidCredentialsHint: "Check both and try again.",
  tooManyAttempts: "Too many attempts. Please try again later.",
  emailTaken: "An account with this email already exists",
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
  "invalid-credentials" | "too-many-attempts" | "unexpected";

export function signInProblem(error: AuthErrorLike): SignInProblem {
  if (error.status === 429) return "too-many-attempts";
  // 401: wrong email, wrong password or wrong portal. 400: the request failed
  // validation on the server, which the form would normally have caught.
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
