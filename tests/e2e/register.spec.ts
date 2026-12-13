// /register: every validation message, a taken email, the rate limit, and the
// rule that sign-up only ever creates a student. Successful registration is
// covered by register-student.setup.ts.
import type { Page } from "@playwright/test";
import {
  ACCOUNTS,
  authPost,
  currentUser,
  expect,
  expectDashboard,
  expectPath,
  fieldError,
  sessionCookie,
  signInViaApi,
  test,
  type Account,
} from "./support";

type Form = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const VALID: Form = {
  name: "Nafisa Karim",
  email: "nafisa.karim@sunrise.school",
  password: "abcd1234",
  confirmPassword: "abcd1234",
};

async function submitRegister(page: Page, changes: Partial<Form>) {
  const form = { ...VALID, ...changes };
  await page.goto("/register");
  for (const [id, value] of Object.entries(form)) {
    await page.locator(`#${id}`).fill(value);
  }
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Exactly these fields show these messages; every other field is clean. */
async function expectFieldErrors(
  page: Page,
  expected: Partial<Record<keyof Form, string>>,
) {
  for (const id of Object.keys(VALID) as (keyof Form)[]) {
    const message = expected[id];
    if (message) {
      await expect(fieldError(page, id)).toHaveText(message);
      await expect(page.locator(`#${id}`)).toHaveAttribute(
        "aria-invalid",
        "true",
      );
    } else {
      await expect(fieldError(page, id)).toHaveCount(0);
    }
  }
}

test.describe("validation", () => {
  test("an empty form shows every required message and sends nothing", async ({
    page,
  }) => {
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/auth/sign-up")) requests += 1;
    });
    await submitRegister(page, {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    });
    await expectFieldErrors(page, {
      name: "Enter your full name",
      email: "Enter your email address",
      password: "Enter a password",
      confirmPassword: "Confirm your password",
    });
    expect(requests).toBe(0);
    await expectPath(page, "/register");
  });

  test("short name, invalid email, short password", async ({ page }) => {
    await submitRegister(page, {
      name: "A",
      email: "nafisa.karim",
      password: "abcd123",
      confirmPassword: "abcd123",
    });
    await expectFieldErrors(page, {
      name: "Name must be at least 2 characters",
      email: "Enter a valid email address",
      password: "Password must be at least 8 characters",
    });
  });

  test("a name over 100 characters", async ({ page }) => {
    await submitRegister(page, { name: "N".repeat(101) });
    await expectFieldErrors(page, {
      name: "Name must be 100 characters or fewer",
    });
  });

  for (const password of ["abcdefgh", "12345678"]) {
    test(`a password without a letter or a number (${password})`, async ({
      page,
    }) => {
      await submitRegister(page, { password, confirmPassword: password });
      await expectFieldErrors(page, {
        password: "Password must contain at least one letter and one number",
      });
    });
  }

  test("a password over 128 characters", async ({ page }) => {
    const password = `a1${"x".repeat(127)}`;
    await submitRegister(page, { password, confirmPassword: password });
    await expectFieldErrors(page, {
      password: "Password must be 128 characters or fewer",
    });
  });

  test("passwords that do not match", async ({ page }) => {
    await submitRegister(page, { confirmPassword: "abcd1235" });
    await expectFieldErrors(page, {
      confirmPassword: "Passwords do not match",
    });
  });

  test("a message clears once the field is fixed", async ({ page }) => {
    await submitRegister(page, { name: "A" });
    await expectFieldErrors(page, {
      name: "Name must be at least 2 characters",
    });
    await page.locator("#name").fill("Al");
    await expectFieldErrors(page, {});
  });
});

test.describe("server answers", () => {
  test("an email already in use, in another case, is refused under Email", async ({
    page,
  }) => {
    await submitRegister(page, {
      name: "Duplicate Person",
      email: ACCOUNTS.student.email.toUpperCase(),
      password: "Abcd12345",
      confirmPassword: "Abcd12345",
    });
    await expectFieldErrors(page, {
      email: "An account with this email already exists",
    });
    await expectPath(page, "/register");
    expect(await sessionCookie(page)).toBeNull();
  });

  test("the 4th attempt within 10 seconds is refused", async ({ page }) => {
    await submitRegister(page, {
      email: ACCOUNTS.student.email,
      password: "Abcd12345",
      confirmPassword: "Abcd12345",
    });
    await expect(fieldError(page, "email")).toHaveText(
      "An account with this email already exists",
    );
    const button = page.getByRole("button", { name: "Create account" });
    for (const expected of [422, 422, 429]) {
      const response = page.waitForResponse((r) =>
        r.url().endsWith("/api/auth/sign-up/email"),
      );
      await button.click();
      expect((await response).status()).toBe(expected);
    }
    await expect(
      page.getByText("Too many attempts. Please try again later.", {
        exact: true,
      }),
    ).toBeVisible();
  });

  test("a server error or a lost connection asks to try again", async ({
    page,
  }) => {
    const retry = page.getByText(
      "We couldn't create your account. Please try again.",
      { exact: true },
    );
    await page.route("**/api/auth/sign-up/email", (route) =>
      route.fulfill({ status: 500, json: { message: "Internal error" } }),
    );
    await submitRegister(page, {});
    await expect(retry).toBeVisible();
    const button = page.getByRole("button", { name: "Create account" });
    await expect(button).toBeEnabled();

    await page.unroute("**/api/auth/sign-up/email");
    await page.route("**/api/auth/sign-up/email", (route) => route.abort());
    // Submitting clears the alert, so seeing it again proves the second answer.
    const failed = page.waitForEvent("requestfailed");
    await button.click();
    await failed;
    await expect(retry).toBeVisible();
    await expectPath(page, "/register");
    expect(await sessionCookie(page)).toBeNull();
  });
});

test.describe("roles cannot be chosen from the browser", () => {
  test("sign-up with role=admin still creates a student", async ({ page }) => {
    const account: Account = {
      role: "student",
      name: "Role Injection",
      email: `e2e.role.${process.env.E2E_RUN_ID}@school.test`,
      password: "Abcd12345",
    };
    const response = await authPost(
      page,
      "/sign-up/email",
      { ...account, confirmPassword: account.password, role: "admin" },
      // Claiming the staff portal changes nothing either.
      { "x-portal": "staff" },
    );
    // `role` is a field users may not set (input: false): on create, Better
    // Auth replaces whatever was sent with the default role.
    expect(response.status()).toBe(200);
    expect(await currentUser(page)).toMatchObject({
      email: account.email,
      role: "student",
    });
    await page.goto("/admin/dashboard");
    await expectDashboard(page, "student", account);
  });

  test("a student cannot change their own role", async ({ page }) => {
    await signInViaApi(page, ACCOUNTS.student);
    // The public update-user route is switched off: profile changes go
    // through the profile server action. (Were it on, Better Auth would also
    // refuse the field: role has input: false.)
    const update = await authPost(page, "/update-user", { role: "admin" });
    expect(update.status()).toBe(404);

    expect(await currentUser(page)).toMatchObject({ role: "student" });
    await page.goto("/admin/dashboard");
    await expectDashboard(page, "student", ACCOUNTS.student);
  });
});
