// Form schemas for sign-in and register. The same schema validates the form
// in the browser (react-hook-form) and the request on the server (the Better
// Auth hook in src/lib/auth.ts), so the rules cannot drift apart.
import * as z from "zod";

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
