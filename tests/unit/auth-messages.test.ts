import { describe, expect, it } from "vitest";
import {
  AUTH_MESSAGES,
  registerProblem,
  signInProblem,
} from "@/features/auth/messages";

describe("auth messages", () => {
  it("uses the wording the brief asks for", () => {
    expect(AUTH_MESSAGES.invalidCredentials).toBe("Invalid email or password");
    expect(AUTH_MESSAGES.tooManyAttempts).toBe(
      "Too many attempts. Please try again later.",
    );
    expect(AUTH_MESSAGES.emailTaken).toBe(
      "An account with this email already exists",
    );
  });
});

describe("signInProblem", () => {
  it("429 is too many attempts", () => {
    expect(signInProblem({ status: 429 })).toBe("too-many-attempts");
  });

  // A wrong portal is answered with 401 too, so it reads as wrong credentials.
  it.each([401, 400])("%i is invalid credentials", (status) => {
    expect(signInProblem({ status })).toBe("invalid-credentials");
  });

  it.each([undefined, 403, 422, 500, 503])("%s is unexpected", (status) => {
    expect(signInProblem({ status })).toBe("unexpected");
  });
});

describe("registerProblem", () => {
  it("429 is too many attempts, before anything else", () => {
    expect(registerProblem({ status: 429 })).toBe("too-many-attempts");
    expect(registerProblem({ status: 429, code: "USER_ALREADY_EXISTS" })).toBe(
      "too-many-attempts",
    );
  });

  it.each(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"])(
    "%s means the email is taken",
    (code) => {
      expect(registerProblem({ status: 422, code })).toBe("email-taken");
    },
  );

  it("400 is invalid input", () => {
    expect(registerProblem({ status: 400, code: "VALIDATION_ERROR" })).toBe(
      "invalid",
    );
  });

  it.each([{}, { status: 500 }, { status: 422, code: "SOMETHING_ELSE" }])(
    "%j is unexpected",
    (error) => {
      expect(registerProblem(error)).toBe("unexpected");
    },
  );
});
