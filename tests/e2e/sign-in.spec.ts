// P-04 /admin/login and P-05 /login: validation, wrong credentials, wrong
// portal, rate limit and successful sign-in for each role.
import {
  ACCOUNTS,
  expect,
  expectDashboard,
  expectPath,
  fieldError,
  fillSignIn,
  HOME,
  ipFor,
  LOGIN_PAGE,
  sessionCookie,
  signInViaApi,
  submitSignIn,
  test,
  type Role,
} from "./support";
import { sessionsFromIp } from "./test-db";

const INVALID = "Invalid email or password";
const INVALID_HINT = "Check both and try again.";
const TOO_MANY = "Too many attempts. Please try again later.";

// /login takes an email or a username (PRD §3.2); /admin/login an email.
const LOGIN_FIELD = {
  "/login": {
    required: "Enter your email or username",
    // Only a value with an "@" is read as an email.
    badEmail: "nafisa.karim@",
  },
  "/admin/login": {
    required: "Enter your email address",
    badEmail: "nafisa.karim",
  },
} as const;

for (const loginPage of ["/login", "/admin/login"] as const) {
  const field = LOGIN_FIELD[loginPage];
  test.describe(`${loginPage} validation`, () => {
    test("an empty form shows both messages and sends nothing", async ({
      page,
    }) => {
      let requests = 0;
      page.on("request", (request) => {
        if (request.url().includes("/api/auth/sign-in")) requests += 1;
      });
      await page.goto(loginPage);
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(fieldError(page, "email")).toHaveText(field.required);
      await expect(fieldError(page, "password")).toHaveText(
        "Enter your password",
      );
      await expect(page.locator("#email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      await expect(page.locator("#password")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(requests).toBe(0);
    });

    test("an invalid email is explained, and the message clears once fixed", async ({
      page,
    }) => {
      await page.goto(loginPage);
      await fillSignIn(page, { email: field.badEmail, password: "x" });
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(fieldError(page, "email")).toHaveText(
        "Enter a valid email address",
      );
      await expect(fieldError(page, "password")).toHaveCount(0);

      await page.locator("#email").fill("nafisa.karim@sunrise.school");
      await expect(fieldError(page, "email")).toHaveCount(0);
      await expect(page.locator("#email")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });
  });
}

test.describe("rejected sign-ins", () => {
  test("a wrong password gets the generic message and no session", async ({
    page,
  }) => {
    await page.goto("/login");
    await fillSignIn(page, {
      email: ACCOUNTS.student.email,
      password: "Wrong12345",
    });
    expect(await submitSignIn(page)).toBe(401);

    await expect(page.getByText(INVALID, { exact: true })).toBeVisible();
    await expect(page.getByText(INVALID_HINT, { exact: true })).toBeVisible();
    await expect(page.locator("#email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.locator("#password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(await sessionCookie(page)).toBeNull();
  });

  test("an unknown email gets the same message", async ({ page }) => {
    await page.goto("/admin/login");
    await fillSignIn(page, {
      email: "nobody@school.test",
      password: "Abcd12345",
    });
    expect(await submitSignIn(page)).toBe(401);
    await expect(page.getByText(INVALID, { exact: true })).toBeVisible();
  });

  const WRONG_PORTAL: [Role, string][] = [
    ["admin", "/login"],
    ["teacher", "/login"],
    ["student", "/admin/login"],
  ];
  for (const [role, loginPage] of WRONG_PORTAL) {
    test(`${role} at ${loginPage}: same message, no cookie, no session row`, async ({
      page,
    }, testInfo) => {
      const account = ACCOUNTS[role];
      const ip = ipFor(testInfo);
      // school_test keeps the sessions earlier runs left behind, and one of
      // them may share this address: count on top of them.
      const before = await sessionsFromIp(ip);
      await page.goto(loginPage);
      await fillSignIn(page, account);
      expect(await submitSignIn(page)).toBe(401);

      await expect(page.getByText(INVALID, { exact: true })).toBeVisible();
      await expect(page.getByText(INVALID_HINT, { exact: true })).toBeVisible();
      await expectPath(page, loginPage);
      expect(await sessionCookie(page)).toBeNull();

      // The right password at the wrong portal left no session row...
      expect(await sessionsFromIp(ip)).toBe(before);
      // ...while the same sign-in at the right portal does store one, so the
      // count above really looks at this test's sessions.
      await signInViaApi(page, account);
      expect(await sessionsFromIp(ip)).toBe(before + 1);
    });
  }

  test("the 4th attempt within 10 seconds is refused", async ({ page }) => {
    await page.goto("/login");
    await fillSignIn(page, {
      email: ACCOUNTS.student.email,
      password: "Wrong12345",
    });
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      expect(await submitSignIn(page)).toBe(401);
    }
    expect(await submitSignIn(page)).toBe(429);
    await expect(page.getByText(TOO_MANY, { exact: true })).toBeVisible();
    expect(await sessionCookie(page)).toBeNull();
  });

  test("a server error or a lost connection asks to try again", async ({
    page,
  }) => {
    const retry = page.getByText("We couldn't sign you in. Please try again.", {
      exact: true,
    });
    await page.goto("/login");
    await fillSignIn(page, ACCOUNTS.student);

    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({ status: 500, json: { message: "Internal error" } }),
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(retry).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();

    await page.unroute("**/api/auth/sign-in/email");
    await page.route("**/api/auth/sign-in/email", (route) => route.abort());
    // Submitting clears the alert, so seeing it again proves the second answer.
    const failed = page.waitForEvent("requestfailed");
    await page.getByRole("button", { name: "Sign in" }).click();
    await failed;
    await expect(retry).toBeVisible();
    await expectPath(page, "/login");
    expect(await sessionCookie(page)).toBeNull();
  });
});

test.describe("successful sign-in", () => {
  for (const role of ["student", "teacher", "admin"] as const) {
    test(`${role} at ${LOGIN_PAGE[role]} → ${HOME[role].path}`, async ({
      page,
    }) => {
      await page.goto(LOGIN_PAGE[role]);
      await fillSignIn(page, ACCOUNTS[role]);
      expect(await submitSignIn(page)).toBe(200);
      await expectDashboard(page, role, ACCOUNTS[role]);
      expect(await sessionCookie(page)).not.toBeNull();
    });
  }

  test("the button shows a spinner and is disabled while signing in", async ({
    page,
  }) => {
    await page.route("**/api/auth/sign-in/email", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.continue();
    });
    await page.goto("/admin/login");
    await fillSignIn(page, ACCOUNTS.admin);
    await page.getByRole("button", { name: "Sign in" }).click();

    const button = page.locator("button[type=submit]");
    await expect(button).toHaveText("Signing in…");
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expectDashboard(page, "admin", ACCOUNTS.admin);
  });

  test("the email is matched without case or surrounding spaces", async ({
    page,
  }) => {
    await page.goto("/admin/login");
    await fillSignIn(page, {
      email: `  ${ACCOUNTS.teacher.email.toUpperCase()}  `,
      password: ACCOUNTS.teacher.password,
    });
    expect(await submitSignIn(page)).toBe(200);
    await expectDashboard(page, "teacher", ACCOUNTS.teacher);
  });

  test("the page asked for opens after sign-in", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await expectPath(page, "/admin/login?callbackUrl=%2Fadmin%2Fdashboard");
    await fillSignIn(page, ACCOUNTS.admin);
    expect(await submitSignIn(page)).toBe(200);
    await expectDashboard(page, "admin", ACCOUNTS.admin);
  });

  test("a page in another area is ignored after sign-in", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await fillSignIn(page, ACCOUNTS.teacher);
    expect(await submitSignIn(page)).toBe(200);
    await expectDashboard(page, "teacher", ACCOUNTS.teacher);
  });

  test("a callbackUrl to another site is ignored", async ({ page }) => {
    await page.goto(
      `/login?callbackUrl=${encodeURIComponent("https://evil.example/dashboard")}`,
    );
    await fillSignIn(page, ACCOUNTS.student);
    expect(await submitSignIn(page)).toBe(200);
    await expectDashboard(page, "student", ACCOUNTS.student);
  });
});
