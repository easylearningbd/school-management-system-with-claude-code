// Registers this run's new student through the form (P-05 register). The
// other tests sign in with this account.
import {
  ACCOUNTS,
  currentUser,
  expect,
  expectDashboard,
  sessionCookie,
  test,
} from "./support";

const student = ACCOUNTS.student;

test("a new student registers, is signed in and lands on /dashboard", async ({
  page,
}) => {
  // Slow the request down so the submitting state can be seen.
  await page.route("**/api/auth/sign-up/email", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });

  await page.goto("/register");
  await page.locator("#name").fill(student.name);
  await page.locator("#email").fill(student.email);
  await page.locator("#password").fill(student.password);
  await page.locator("#confirmPassword").fill(student.password);
  await page.getByRole("button", { name: "Create account" }).click();

  const button = page.locator("button[type=submit]");
  await expect(button).toHaveText("Creating account…");
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute("aria-busy", "true");

  await expectDashboard(page, "student", student);
  expect(await sessionCookie(page)).not.toBeNull();
  expect(await currentUser(page)).toMatchObject({
    email: student.email,
    name: student.name,
    role: "student",
  });
});
