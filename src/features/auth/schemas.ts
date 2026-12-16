// Form schemas for sign-in and register. The same schema validates the form
// in the browser (react-hook-form) and the request on the server (the Better
// Auth hook in src/lib/auth.ts), so the rules cannot drift apart.
import * as z from "zod";
import { isValidUsername } from "./rules";

export const NAME_MIN = 2;
export const NAME_MAX = 100;
export const PASSWORD_MIN = 8;
// Better Auth's default maximum; checked here so the form explains it.
export const PASSWORD_MAX = 128;

// Each `error` below is the message for a missing (or non-string) value, which
// only a hand-made request can send; the form always sends strings.
const emailField = z
  .string({ error: "Enter your email address" })
  .trim()
  .min(1, "Enter your email address")
  .pipe(z.email("Enter a valid email address"));

export const loginSchema = z.object({
  email: emailField,
  // Never trimmed: spaces can be part of a password.
  password: z
    .string({ error: "Enter your password" })
    .min(1, "Enter your password"),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.input<typeof loginSchema>;
export type LoginValues = z.output<typeof loginSchema>;

const IDENTIFIER_REQUIRED = "Enter your email or username";
const EMAIL = z.email();

/**
 * The student login form (P-05): one field for an email or a username. With
 * an "@" it is an email and must look like one; anything else is sent as a
 * username, and a wrong one gets the same answer as a wrong password. The
 * field keeps the name "email" the staff form has, so the two forms share
 * one component.
 */
export const studentLoginSchema = loginSchema.extend({
  email: z
    .string({ error: IDENTIFIER_REQUIRED })
    .trim()
    .min(1, { error: IDENTIFIER_REQUIRED, abort: true })
    .refine((value) => !value.includes("@") || EMAIL.safeParse(value).success, {
      error: "Enter a valid email address",
    }),
});

/** Whether the student login field holds an email (else a username). */
export function isEmailIdentifier(value: string): boolean {
  return value.includes("@");
}

/**
 * The body of a username sign-in (/sign-in/username), checked by the Better
 * Auth hook. A username that breaks the rules can't exist, so it is refused
 * before any lookup, the same way as a wrong one.
 */
export const usernameLoginSchema = z.object({
  username: z
    .string({ error: IDENTIFIER_REQUIRED })
    .min(1, { error: IDENTIFIER_REQUIRED, abort: true })
    .refine(isValidUsername, { error: "Invalid username or password" }),
  password: loginSchema.shape.password,
  rememberMe: z.boolean().optional(),
});

/**
 * The password policy (PRD §3.5), the one rule for every new password:
 * register and Update Password. Use newPasswordField() in a form, so an empty
 * field gets that form's own "required" message instead of these.
 */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer`)
  .refine(
    (value) => /\p{L}/u.test(value) && /\p{Nd}/u.test(value),
    "Password must contain at least one letter and one number",
  );

/** A new-password field: `required` when empty, otherwise the policy. */
export function newPasswordField(required: string) {
  // pipe() stops at the first schema's error, so an empty field shows only
  // `required`, not the policy messages as well.
  return z.string({ error: required }).min(1, required).pipe(passwordSchema);
}

const passwordPair = z.object({
  password: newPasswordField("Enter a password"),
  confirmPassword: z
    .string({ error: "Confirm your password" })
    .min(1, "Confirm your password"),
});

export const registerSchema = z
  .object({
    name: z
      .string({ error: "Enter your full name" })
      .trim()
      .min(1, "Enter your full name")
      .min(NAME_MIN, `Name must be at least ${NAME_MIN} characters`)
      .max(NAME_MAX, `Name must be ${NAME_MAX} characters or fewer`),
    email: emailField,
  })
  .extend(passwordPair.shape)
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
    // Compare as soon as both password fields are valid, even while another
    // field still has an error.
    when: (payload) => passwordPair.safeParse(payload.value).success,
  });

export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterValues = z.output<typeof registerSchema>;

/**
 * The Account Information password of an account the admin makes (Student
 * Create, Create Staff; PRD §3.5, OQ-23, OQ-24): the designed default
 * "123456", which must be changed at the first sign-in, or a custom one
 * under the policy.
 */
export const PASSWORD_MODES = ["DEFAULT", "CUSTOM"] as const;
export type PasswordMode = (typeof PASSWORD_MODES)[number];

/**
 * Shorter than the password policy on purpose: Better Auth checks the
 * policy on new passwords only, and the user must choose a new one at the
 * first sign-in (must_change_password).
 */
export const DEFAULT_PASSWORD = "123456";

/**
 * A Custom Password's messages: each field's first problem, or nothing.
 * Password and Confirm Password are never trimmed.
 */
export function customPasswordErrors(
  password: string,
  confirmPassword: string,
): { password?: string; confirmPassword?: string } {
  const errors: { password?: string; confirmPassword?: string } = {};
  if (password === "") errors.password = "Password is required";
  else {
    const policy = passwordSchema.safeParse(password);
    if (!policy.success) errors.password = policy.error.issues[0]?.message;
  }
  if (confirmPassword === "") {
    errors.confirmPassword = "Confirm Password is required";
  } else if (password !== "" && confirmPassword !== password) {
    errors.confirmPassword = "Passwords do not match";
  }
  return errors;
}
