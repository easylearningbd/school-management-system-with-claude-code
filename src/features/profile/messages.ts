// What the profile forms say (PRD §3.5). Field messages are shown under the
// field; the others are toasts.
import { AUTH_MESSAGES } from "@/features/auth/messages";

export const PROFILE_MESSAGES = {
  nameRequired: "Name is required",
  nameTooShort: "Name must be at least 2 characters",
  nameTooLong: "Name must be 100 characters or fewer",
  phoneInvalid: "Enter a valid phone number",
  dateOfBirthNotPast: "Date of birth must be in the past",
  dateOfBirthTooEarly: "Date of birth must be after 01 Jan 1900",
  currentPasswordRequired: "Current password is required",
  currentPasswordIncorrect: "Current password is incorrect",
  newPasswordRequired: "New password is required",
  newPasswordUnchanged:
    "New password must be different from the current password",
  confirmPasswordRequired: "Please confirm your new password",
  passwordsDoNotMatch: "Passwords do not match",
  checkFields: "Check the highlighted fields.",
  tooManyAttempts: AUTH_MESSAGES.tooManyAttempts,
  profileUpdated: "Profile updated successfully",
  passwordUpdated: "Password updated successfully",
  // The default password from Student Create must be replaced first.
  setNewPassword: "Please set a new password to continue.",
  // A-48: a teacher with a staff record (T-16).
  managedByOffice: "Managed by the school office",
  managedByOfficeRefused:
    "Your name, phone and date of birth are managed by the school office.",
  profileUpdateFailed: "We couldn't update your profile. Please try again.",
  passwordUpdateFailed: "We couldn't update your password. Please try again.",
} as const;
