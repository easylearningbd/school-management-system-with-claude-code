// The sidebar opens the group that holds the page shown and marks that page
// (PRD §4.1). This runs over every group of every role's menu, so a group
// added later is covered too.
import { describe, expect, it } from "vitest";
import {
  isCurrentPage,
  isGroupActive,
  NAV,
  type NavGroup,
} from "@/components/layout/nav-config";
import type { Role } from "@/features/auth/rules";

const ROLES: Role[] = ["admin", "teacher", "student"];

function groupsOf(role: Role): NavGroup[] {
  return NAV[role]
    .flatMap((section) => section.items)
    .filter((item): item is NavGroup => item.kind === "group");
}

// Every built page that sits in a group: [role, group label, page href].
const groupPages = ROLES.flatMap((role) =>
  groupsOf(role).flatMap((group) =>
    group.items.flatMap((child) =>
      child.href ? [[role, group.label, child.href] as const] : [],
    ),
  ),
);

describe("sidebar groups", () => {
  it("have built pages in more than one group", () => {
    const groups = new Set(groupPages.map(([, label]) => label));
    expect(groups).toEqual(new Set(["Academic", "Student Info"]));
  });

  it.each(groupPages)(
    "%s: only %s is active on %s and the pages under it",
    (role, label, href) => {
      for (const pathname of [href, `${href}/new`, `${href}/7/edit`]) {
        const active = groupsOf(role)
          .filter((group) => isGroupActive(group, pathname))
          .map((group) => group.label);
        expect(active).toEqual([label]);
      }
    },
  );

  it("are not active on a page that only starts with the same letters", () => {
    for (const [role, , href] of groupPages) {
      const active = groupsOf(role).filter((group) =>
        isGroupActive(group, `${href}-old`),
      );
      expect(active).toEqual([]);
    }
  });

  it("give each built page its own address", () => {
    const hrefs = groupPages.map(([, , href]) => href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("the admin's Student Info group (PRD §4.1, Student Category 2.png)", () => {
  const studentInfo = groupsOf("admin").find(
    (group) => group.label === "Student Info",
  );

  it("lists the designed pages; Guardian and Student Category are built", () => {
    expect(studentInfo?.items).toEqual([
      { label: "Students" },
      { label: "Guardian", href: "/admin/guardians" },
      { label: "Student Category", href: "/admin/students/categories" },
      { label: "Promote Students" },
    ]);
  });

  it("opens on the Student Category page, with that page current", () => {
    const pathname = "/admin/students/categories";
    expect(studentInfo && isGroupActive(studentInfo, pathname)).toBe(true);
    expect(
      studentInfo?.items.filter((child) => isCurrentPage(child.href, pathname)),
    ).toEqual([{ label: "Student Category", href: pathname }]);
  });

  it("sits in the Students section", () => {
    const section = NAV.admin.find((s) =>
      s.items.some(
        (item) => item.kind === "group" && item.label === "Student Info",
      ),
    );
    expect(section?.label).toBe("Students");
  });
});

describe("the teacher's Students section (Teacher Dashboard/Guardian List.png)", () => {
  const section = NAV.teacher.find((s) => s.label === "Students");
  const studentInfo = groupsOf("teacher").find(
    (group) => group.label === "Student Info",
  );

  it("holds Student Info, then Attendance", () => {
    expect(section?.items.map((item) => item.label)).toEqual([
      "Student Info",
      "Attendance",
    ]);
  });

  it("lists Students (not built) and Guardian, the read-only list", () => {
    expect(studentInfo?.items).toEqual([
      { label: "Students" },
      { label: "Guardian", href: "/teacher/guardians" },
    ]);
  });

  it("opens on the Guardian page, with that page current", () => {
    const pathname = "/teacher/guardians";
    expect(studentInfo && isGroupActive(studentInfo, pathname)).toBe(true);
    expect(
      studentInfo?.items.filter((child) => isCurrentPage(child.href, pathname)),
    ).toEqual([{ label: "Guardian", href: pathname }]);
  });

  it("has no Website Setup or Gallery (OQ-5)", () => {
    const labels = NAV.teacher.flatMap((s) => [
      s.label,
      ...s.items.map((item) => item.label),
    ]);
    expect(labels).not.toContain("Website Setup");
    expect(labels).not.toContain("Gallery");
  });
});
