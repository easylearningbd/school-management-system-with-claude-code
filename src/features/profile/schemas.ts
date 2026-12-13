// Profile form schemas. The same schema validates the form in the browser
// (react-hook-form) and the input again in the server action.
import * as z from "zod";
import {
  NAME_MAX,
  NAME_MIN,
  newPasswordField,
  PASSWORD_MAX,
} from "@/features/auth/schemas";
import { todayAtSchool } from "@/lib/format";
import { PROFILE_MESSAGES as M } from "./messages";
import { dateOfBirthProblem, isValidPhone } from "./rules";

// Each `error` below is the message for a missing (or non-string) value,
// which only a hand-made request can send; the forms always send strings.

export const profileSchema = z.object({
  name: z
    .string({ error: M.nameRequired })
    .trim()
    .min(1, M.nameRequired)
    .min(NAME_MIN, M.nameTooShort)
    .max(NAME_MAX, M.nameTooLong),
  // Optional: an empty field clears the value.
  phone: z
    .string({ error: M.phoneInvalid })
    .trim()
    .refine((value) => value === "" || isValidPhone(value), M.phoneInvalid),
  // "YYYY-MM-DD" from the date input, or empty. "Today" is read when the
  // value is checked, never when this module loads.
  dateOfBirth: z
    .string({ error: M.dateOfBirthNotPast })
    .trim()
    .superRefine((value, ctx) => {
      if (value === "") return;
      const problem = dateOfBirthProblem(value, todayAtSchool());
      if (problem) {
        ctx.addIssue({
          code: "custom",
          message:
            problem === "too-early"
              ? M.dateOfBirthTooEarly
              : M.dateOfBirthNotPast,
        });
      }
    }),
});

export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileValues = z.output<typeof profileSchema>;

const currentPassword = z
  .string({ error: M.currentPasswordRequired })
  .min(1, M.currentPasswordRequired)
  // No password is longer than the policy allows, so a longer one cannot be
  // the current password (Better Auth refuses to check it).
  .max(PASSWORD_MAX, M.currentPasswordIncorrect);
const newPassword = newPasswordField(M.newPasswordRequired);
const confirmPassword = z
  .string({ error: M.confirmPasswordRequired })
  .min(1, M.confirmPasswordRequired);

// The two comparisons run as soon as the fields they compare are valid, even
// while another field still has an error.
const currentAndNew = z.object({ currentPassword, newPassword });
const newAndConfirm = z.object({ newPassword, confirmPassword });

export const changePasswordSchema = z
  .object({ currentPassword, newPassword, confirmPassword })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: M.newPasswordUnchanged,
    path: ["newPassword"],
    when: (payload) => currentAndNew.safeParse(payload.value).success,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: M.passwordsDoNotMatch,
    path: ["confirmPassword"],
    when: (payload) => newAndConfirm.safeParse(payload.value).success,
  });

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type ChangePasswordValues = z.output<typeof changePasswordSchema>;
