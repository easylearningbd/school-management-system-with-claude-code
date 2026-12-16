// A-50 Designation (PRD §4 Staff, Staff Designation 2.png): the admin-only
// name + status page under Staff ▸ Designations, with an "SL" column and no
// row checkboxes or bulk delete. Its records are named
// "ZZ Test Designation <run id> …" and deleted through the UI at the end.
import { nameStatusChecklist } from "./name-status-checklist";
import {
  ACCOUNTS,
  expect,
  HOME,
  signInViaApi,
  test,
  type Role,
} from "./support";

nameStatusChecklist({
  title: "Designation",
  singular: "designation",
  plural: "designations",
  path: "/admin/staff/designations",
  table: "designation",
  selectable: false,
  serialLabel: "SL",
  navGroup: "Staff",
  navLabel: "Designations",
  testLabel: "Designation",
});

test.describe("Designation in the other menus", () => {
  for (const role of ["teacher", "student"] as const satisfies Role[]) {
    test(`a ${role}'s sidebar has no Designations`, async ({ page }) => {
      await signInViaApi(page, ACCOUNTS[role]);
      await page.goto(HOME[role].path);
      await expect(page.getByText(HOME[role].marker).first()).toBeVisible();
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      await expect(nav.getByRole("link").first()).toBeVisible();
      await expect(nav.getByText("Designation")).toHaveCount(0);
    });
  }
});
