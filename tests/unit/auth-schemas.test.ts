import { describe, expect, it } from "vitest";
import {
  loginSchema,
  NAME_MAX,
  PASSWORD_MAX,
  registerSchema,
} from "@/features/auth/schemas";

/** The first message for each field: what the form shows under it. */
function firstMessages(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  const messages = new Map<string, string>();
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.join(".");
    if (!messages.has(key)) messages.set(key, issue.message);
  }
  return Object.fromEntries(messages);
}

const VALID_LOGIN = { email: "nafisa.karim@sunrise.school", password: "x" };

const VALID_REGISTER = {
  name: "Nafisa Karim",
  email: "nafisa.karim@sunrise.school",
  password: "abcd1234",
  confirmPassword: "abcd1234",
};

const register = (changes: Partial<Record<string, unknown>>) =>
  firstMessages(registerSchema.safeParse({ ...VALID_REGISTER, ...changes }));

// The server runs these schemas on raw request bodies, so a missing field must
// get the same message as an empty one rather than Zod's generic text.
describe("auth schemas: missing fields", () => {
  it("login: missing email and password", () => {
    expect(firstMessages(loginSchema.safeParse({}))).toEqual({
      email: "Enter your email address",
      password: "Enter your password",
    });
  });

  it("register: every field missing", () => {
    expect(firstMessages(registerSchema.safeParse({}))).toEqual({
      name: "Enter your full name",
      email: "Enter your email address",
      password: "Enter a password",
      confirmPassword: "Confirm your password",
    });
  });

  it("register: only confirmPassword missing", () => {
    const { name, email, password } = VALID_REGISTER;
    const result = registerSchema.safeParse({ name, email, password });
    expect(firstMessages(result)).toEqual({
      confirmPassword: "Confirm your password",
    });
  });

  it("a non-string value gets the missing-field message", () => {
    expect(
      firstMessages(loginSchema.safeParse({ email: 42, password: 42 })),
    ).toEqual({
      email: "Enter your email address",
      password: "Enter your password",
    });
  });
});

describe("loginSchema", () => {
  it("accepts a valid email and password", () => {
    expect(loginSchema.safeParse(VALID_LOGIN).success).toBe(true);
  });

  it("empty and blank fields", () => {
    expect(
      firstMessages(loginSchema.safeParse({ email: "", password: "" })),
    ).toEqual({
      email: "Enter your email address",
      password: "Enter your password",
    });
    expect(
      firstMessages(loginSchema.safeParse({ ...VALID_LOGIN, email: "   " })),
    ).toEqual({ email: "Enter your email address" });
  });

  it.each(["nafisa", "nafisa@", "@sunrise.school", "nafisa @sunrise.school"])(
    "rejects the invalid email %j",
    (email) => {
      expect(
        firstMessages(loginSchema.safeParse({ ...VALID_LOGIN, email })),
      ).toEqual({ email: "Enter a valid email address" });
    },
  );

  it("trims the email but never the password", () => {
    const result = loginSchema.parse({
      email: "  Nafisa.Karim@Sunrise.School  ",
      password: "  secret  ",
    });
    expect(result.email).toBe("Nafisa.Karim@Sunrise.School");
    expect(result.password).toBe("  secret  ");
  });

  it("a password of spaces is still a password", () => {
    expect(
      loginSchema.safeParse({ ...VALID_LOGIN, password: "   " }).success,
    ).toBe(true);
  });

  it("Remember me is an optional boolean", () => {
    expect(
      loginSchema.safeParse({ ...VALID_LOGIN, rememberMe: true }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ ...VALID_LOGIN, rememberMe: "yes" }).success,
    ).toBe(false);
  });
});

describe("registerSchema", () => {
  it("accepts a valid form and trims name and email", () => {
    const result = registerSchema.parse({
      ...VALID_REGISTER,
      name: "  Nafisa Karim  ",
      email: " nafisa.karim@sunrise.school ",
    });
    expect(result.name).toBe("Nafisa Karim");
    expect(result.email).toBe("nafisa.karim@sunrise.school");
  });

  describe("name", () => {
    it.each(["", "   "])("%j is missing", (name) => {
      expect(register({ name })).toEqual({ name: "Enter your full name" });
    });

    it.each(["A", "  A  "])("%j is too short", (name) => {
      expect(register({ name })).toEqual({
        name: "Name must be at least 2 characters",
      });
    });

    it("2 and 100 characters are allowed", () => {
      expect(register({ name: "Al" })).toEqual({});
      expect(register({ name: "N".repeat(NAME_MAX) })).toEqual({});
    });

    it("101 characters is too long", () => {
      expect(register({ name: "N".repeat(NAME_MAX + 1) })).toEqual({
        name: "Name must be 100 characters or fewer",
      });
    });
  });

  describe("email", () => {
    it("empty", () => {
      expect(register({ email: "" })).toEqual({
        email: "Enter your email address",
      });
    });

    it("invalid", () => {
      expect(register({ email: "nafisa.karim" })).toEqual({
        email: "Enter a valid email address",
      });
    });
  });

  describe("password", () => {
    const password = (value: string) =>
      register({ password: value, confirmPassword: value });

    it("empty", () => {
      expect(register({ password: "" })).toEqual({
        password: "Enter a password",
      });
    });

    it("7 characters is too short, 8 is enough", () => {
      expect(password("abcd123")).toEqual({
        password: "Password must be at least 8 characters",
      });
      expect(password("abcd1234")).toEqual({});
    });

    it("128 characters is allowed, 129 is too long", () => {
      const max = `a1${"x".repeat(PASSWORD_MAX - 2)}`;
      expect(password(max)).toEqual({});
      expect(password(`${max}x`)).toEqual({
        password: "Password must be 128 characters or fewer",
      });
    });

    it.each(["abcdefgh", "12345678", "!@#$%^&*", "        "])(
      "%j needs a letter and a number",
      (value) => {
        expect(password(value)).toEqual({
          password: "Password must include at least one letter and one number",
        });
      },
    );

    it("letters and digits from other scripts count", () => {
      expect(password("পাসওয়ার্ড১২৩")).toEqual({});
    });
  });

  describe("confirm password", () => {
    it("empty", () => {
      expect(register({ confirmPassword: "" })).toEqual({
        confirmPassword: "Confirm your password",
      });
    });

    it("must match the password exactly", () => {
      expect(register({ confirmPassword: "abcd1235" })).toEqual({
        confirmPassword: "Passwords do not match",
      });
      expect(register({ confirmPassword: "ABCD1234" })).toEqual({
        confirmPassword: "Passwords do not match",
      });
    });

    it("a mismatch shows even while another field has an error", () => {
      expect(
        register({ name: "", email: "bad", confirmPassword: "abcd1235" }),
      ).toEqual({
        name: "Enter your full name",
        email: "Enter a valid email address",
        confirmPassword: "Passwords do not match",
      });
    });

    it("no mismatch message while the password itself is invalid", () => {
      expect(register({ password: "short1", confirmPassword: "x" })).toEqual({
        password: "Password must be at least 8 characters",
      });
    });
  });
});
