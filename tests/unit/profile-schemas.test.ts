import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type * as z from "zod";
import { fieldErrorsOf } from "@/lib/action-result";
import {
  changePasswordSchema,
  profileSchema,
} from "@/features/profile/schemas";

/** The first message for each field: what the form shows under it. */
function messages(result: z.ZodSafeParseResult<unknown>) {
  return result.success ? {} : fieldErrorsOf(result.error);
}

// 12:00 on 14 Dec 2026 at the school (Asia/Dhaka, UTC+6).
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-14T06:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

const VALID_PROFILE = {
  name: "Kamal Hossain",
  phone: "+880 1711-204518",
  dateOfBirth: "1990-05-17",
};

const profile = (changes: Partial<Record<string, unknown>>) =>
  messages(profileSchema.safeParse({ ...VALID_PROFILE, ...changes }));

describe("profile schema", () => {
  it("accepts a full profile and trims it", () => {
    const result = profileSchema.parse({
      name: "  Kamal Hossain  ",
      phone: " 01711204518 ",
      dateOfBirth: "1990-05-17",
    });
    expect(result).toEqual({
      name: "Kamal Hossain",
      phone: "01711204518",
      dateOfBirth: "1990-05-17",
    });
  });

  it("phone and date of birth are optional", () => {
    expect(profile({ phone: "", dateOfBirth: "" })).toEqual({});
    expect(profile({ phone: "   " })).toEqual({});
  });

  describe("name", () => {
    it.each(["", "   "])("%j: Name is required", (name) => {
      expect(profile({ name })).toEqual({ name: "Name is required" });
    });

    it.each(["A", "  A  "])("%j: too short", (name) => {
      expect(profile({ name })).toEqual({
        name: "Name must be at least 2 characters",
      });
    });

    it("2 and 100 characters are fine; 101 is too long", () => {
      expect(profile({ name: "Al" })).toEqual({});
      expect(profile({ name: "N".repeat(100) })).toEqual({});
      expect(profile({ name: "N".repeat(101) })).toEqual({
        name: "Name must be 100 characters or fewer",
      });
    });
  });

  describe("phone", () => {
    it.each(["01711204518", "+880 1711-204518", "1234567", "1".repeat(20)])(
      "%j is valid",
      (phone) => {
        expect(profile({ phone })).toEqual({});
      },
    );

    it.each([
      "123456", // 6 characters
      "1".repeat(21),
      "01711 2045 18x",
      "(017) 112045",
      "017.112.045",
      "+-- -- --",
    ])("%j: Enter a valid phone number", (phone) => {
      expect(profile({ phone })).toEqual({
        phone: "Enter a valid phone number",
      });
    });
  });

  describe("date of birth", () => {
    it.each(["2026-12-13", "1900-01-02", "2000-02-29"])(
      "%j is in the past",
      (dateOfBirth) => {
        expect(profile({ dateOfBirth })).toEqual({});
      },
    );

    it.each([
      "2026-12-14", // today at the school
      "2026-12-15",
      "2090-01-01",
      "2023-02-30", // no such day
      "2001-02-29",
      "17/05/1990",
      "yesterday",
    ])("%j: Date of birth must be in the past", (dateOfBirth) => {
      expect(profile({ dateOfBirth })).toEqual({
        dateOfBirth: "Date of birth must be in the past",
      });
    });

    it.each(["1900-01-01", "1899-12-31", "0999-06-01"])(
      "%j is too early",
      (dateOfBirth) => {
        expect(profile({ dateOfBirth })).toEqual({
          dateOfBirth: "Date of birth must be after 01 Jan 1900",
        });
      },
    );
  });

  it("missing fields get the field's own message, not Zod's", () => {
    expect(messages(profileSchema.safeParse({}))).toEqual({
      name: "Name is required",
      phone: "Enter a valid phone number",
      dateOfBirth: "Date of birth must be in the past",
    });
  });

  it("ignores fields the form does not have (email, role, id)", () => {
    const result = profileSchema.parse({
      ...VALID_PROFILE,
      email: "someone@else.test",
      role: "admin",
      id: "another-user",
    });
    expect(Object.keys(result).sort()).toEqual([
      "dateOfBirth",
      "name",
      "phone",
    ]);
  });
});

const VALID_CHANGE = {
  currentPassword: "OldPass123",
  newPassword: "NewPass456",
  confirmPassword: "NewPass456",
};

const change = (changes: Partial<Record<string, unknown>>) =>
  messages(changePasswordSchema.safeParse({ ...VALID_CHANGE, ...changes }));

describe("change password schema", () => {
  it("accepts a valid change", () => {
    expect(change({})).toEqual({});
  });

  it("all fields empty: three messages", () => {
    expect(
      change({ currentPassword: "", newPassword: "", confirmPassword: "" }),
    ).toEqual({
      currentPassword: "Current password is required",
      newPassword: "New password is required",
      confirmPassword: "Please confirm your new password",
    });
  });

  it("missing fields get the same messages as empty ones", () => {
    expect(messages(changePasswordSchema.safeParse({}))).toEqual({
      currentPassword: "Current password is required",
      newPassword: "New password is required",
      confirmPassword: "Please confirm your new password",
    });
  });

  it("current password: required, never trimmed", () => {
    expect(change({ currentPassword: "" })).toEqual({
      currentPassword: "Current password is required",
    });
    expect(
      changePasswordSchema.parse({ ...VALID_CHANGE, currentPassword: " a b " }),
    ).toMatchObject({ currentPassword: " a b " });
  });

  it("a current password longer than any password can be is incorrect", () => {
    expect(change({ currentPassword: "a1".repeat(65) })).toEqual({
      currentPassword: "Current password is incorrect",
    });
  });

  it("new password shorter than 8 characters", () => {
    expect(
      change({ newPassword: "abc123", confirmPassword: "abc123" }),
    ).toEqual({
      newPassword: "Password must be at least 8 characters",
    });
  });

  it.each(["abcdefgh", "12345678", "!@#$%^&*"])(
    "new password %j needs a letter and a number",
    (newPassword) => {
      expect(change({ newPassword, confirmPassword: newPassword })).toEqual({
        newPassword: "Password must contain at least one letter and one number",
      });
    },
  );

  it("new password over 128 characters", () => {
    const newPassword = `a1${"x".repeat(127)}`;
    expect(change({ newPassword, confirmPassword: newPassword })).toEqual({
      newPassword: "Password must be 128 characters or fewer",
    });
  });

  it("new password the same as the current one", () => {
    expect(
      change({ newPassword: "OldPass123", confirmPassword: "OldPass123" }),
    ).toEqual({
      newPassword: "New password must be different from the current password",
    });
  });

  it("confirm empty", () => {
    expect(change({ confirmPassword: "" })).toEqual({
      confirmPassword: "Please confirm your new password",
    });
  });

  it("confirm does not match (case counts)", () => {
    expect(change({ confirmPassword: "NewPass457" })).toEqual({
      confirmPassword: "Passwords do not match",
    });
    expect(change({ confirmPassword: "newpass456" })).toEqual({
      confirmPassword: "Passwords do not match",
    });
  });

  it("the mismatch shows even while the current password is empty", () => {
    expect(
      change({ currentPassword: "", confirmPassword: "Other999" }),
    ).toEqual({
      currentPassword: "Current password is required",
      confirmPassword: "Passwords do not match",
    });
  });

  it("no mismatch or same-as-current message while the new password is invalid", () => {
    expect(
      change({
        currentPassword: "short1",
        newPassword: "short1",
        confirmPassword: "x",
      }),
    ).toEqual({ newPassword: "Password must be at least 8 characters" });
  });

  it("same as current and a mismatch at once: both fields say so", () => {
    expect(
      change({ newPassword: "OldPass123", confirmPassword: "OldPass124" }),
    ).toEqual({
      newPassword: "New password must be different from the current password",
      confirmPassword: "Passwords do not match",
    });
  });
});
