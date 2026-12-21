// The sidebar opens the group that holds the page shown and marks that page
// (PRD §4.1). This runs over every group of every role's menu, so a group
// added later is covered too.
import { describe, expect, it } from "vitest";
import {
  currentChildHref,
  currentLinkHref,
  isCurrentPage,
  isGroupActive,
  NAV,
  STUDENT_MORE,
  STUDENT_TABS,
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
    expect(groups).toEqual(
      new Set([
        "Academic",
        "Routines",
        "Examination",
        "Homeworks",
        "Student Info",
        "Online admission",
        "Attendance",
        "Leave",
        "Fees",
        "Report",
        "Staff",
      ]),
    );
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
    // A page under another (Student Category under Students) is skipped:
    // its group is rightly active on any page under the outer one.
    const nested = (href: string) =>
      groupPages.some(([, , other]) => href.startsWith(`${other}/`));
    for (const [role, , href] of groupPages) {
      expect(isCurrentPage(href, `${href}-old`)).toBe(false);
      if (nested(href)) continue;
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

  it("lists the designed pages, all built (A-34 Promote Students too)", () => {
    expect(studentInfo?.items).toEqual([
      { label: "Students", href: "/admin/students" },
      { label: "Guardian", href: "/admin/guardians" },
      { label: "Student Category", href: "/admin/students/categories" },
      { label: "Promote Students", href: "/admin/students/promote" },
    ]);
  });

  it.each(["/admin/students/categories", "/admin/students/promote"])(
    "opens on %s, with that page current only",
    (pathname) => {
      // /admin/students is a prefix of it: the longer link wins.
      expect(studentInfo && isGroupActive(studentInfo, pathname)).toBe(true);
      expect(studentInfo && currentChildHref(studentInfo, pathname)).toBe(
        pathname,
      );
    },
  );

  it.each(["/admin/students", "/admin/students/new", "/admin/students/7/edit"])(
    "keeps Students current on %s",
    (pathname) => {
      expect(studentInfo && currentChildHref(studentInfo, pathname)).toBe(
        "/admin/students",
      );
    },
  );

  it("sits in the Students section", () => {
    const section = NAV.admin.find((s) =>
      s.items.some(
        (item) => item.kind === "group" && item.label === "Student Info",
      ),
    );
    expect(section?.label).toBe("Students");
  });
});

describe("the admin's Staff group (A-47 Staff, A-49 Department, A-50 Designation)", () => {
  const staff = groupsOf("admin").find((group) => group.label === "Staff");

  it("lists one Staff item, then Departments and Designations", () => {
    expect(staff?.items).toEqual([
      { label: "Staff", href: "/admin/staff" },
      { label: "Departments", href: "/admin/staff/departments" },
      { label: "Designations", href: "/admin/staff/designations" },
    ]);
  });

  it.each(["/admin/staff/departments", "/admin/staff/designations"])(
    "opens on %s, with that page current",
    (pathname) => {
      expect(staff && isGroupActive(staff, pathname)).toBe(true);
      expect(staff && currentChildHref(staff, pathname)).toBe(pathname);
    },
  );

  it.each([
    "/admin/staff",
    "/admin/staff/new",
    "/admin/staff/abc123XYZ/edit",
    "/admin/staff?department=2&q=x",
  ])("keeps Staff current on %s", (pathname) => {
    const path = pathname.split("?")[0] ?? pathname;
    expect(staff && isGroupActive(staff, path)).toBe(true);
    expect(staff && currentChildHref(staff, path)).toBe("/admin/staff");
  });

  it("is not in the teacher's or the student's menu", () => {
    for (const role of ["teacher", "student"] as const) {
      const labels = NAV[role].flatMap((s) => [
        s.label,
        ...s.items.flatMap((item) =>
          item.kind === "group"
            ? [item.label, ...item.items.map((child) => child.label)]
            : [item.label],
        ),
      ]);
      expect(labels, role).not.toContain("Departments");
      expect(labels, role).not.toContain("Designations");
      expect(labels, role).not.toContain("Staff");
    }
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

  it("lists Students and Guardian, the read-only lists", () => {
    expect(studentInfo?.items).toEqual([
      { label: "Students", href: "/teacher/students" },
      { label: "Guardian", href: "/teacher/guardians" },
    ]);
  });

  it("keeps Students current on a student's details page", () => {
    const pathname = "/teacher/students/12";
    expect(studentInfo && isGroupActive(studentInfo, pathname)).toBe(true);
    expect(studentInfo && currentChildHref(studentInfo, pathname)).toBe(
      "/teacher/students",
    );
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

describe("the Class Routine entries (A-14, T-04, S-03)", () => {
  const routines = (role: "admin" | "teacher") =>
    groupsOf(role).find((group) => group.label === "Routines");

  it("opens the admin's and the teacher's calendars and exam routines", () => {
    expect(routines("admin")?.items).toEqual([
      { label: "Class routine", href: "/admin/routines/class-routine" },
      { label: "Exam routine", href: "/admin/routines/exam-routine" },
    ]);
    expect(routines("teacher")?.items).toEqual([
      { label: "Class routine", href: "/teacher/routines/class-routine" },
      { label: "Exam routine", href: "/teacher/routines/exam-routine" },
    ]);
  });

  it("keeps Exam routine current on its list, Add and Edit pages (A-16, A-17, T-06, T-07)", () => {
    for (const role of ["admin", "teacher"] as const) {
      const group = routines(role);
      for (const page of ["", "/new", "/12/edit"]) {
        const pathname = `/${role}/routines/exam-routine${page}`;
        expect(group && isGroupActive(group, pathname)).toBe(true);
        expect(group && currentChildHref(group, pathname)).toBe(
          `/${role}/routines/exam-routine`,
        );
      }
    }
  });

  it("keeps Class routine current on the Add page", () => {
    for (const role of ["admin", "teacher"] as const) {
      const group = routines(role);
      const pathname = `/${role}/routines/class-routine/new`;
      expect(group && isGroupActive(group, pathname)).toBe(true);
      expect(group && currentChildHref(group, pathname)).toBe(
        `/${role}/routines/class-routine`,
      );
    }
  });

  it("gives the teacher one Exam routine, in Routines, and no My routine", () => {
    const labels = NAV.teacher.flatMap((section) =>
      section.items.flatMap((item) => [
        item.label,
        ...(item.kind === "group"
          ? item.items.map((child) => child.label)
          : []),
      ]),
    );
    expect(labels.filter((label) => label === "Exam routine")).toHaveLength(1);
    expect(labels).not.toContain("My routine");
    expect(
      NAV.teacher
        .find((section) => section.label === "Teaching")
        ?.items.map((item) => item.label),
    ).toEqual(["Routines", "Examination", "Homeworks"]);
  });

  it("links the student's Class routine and the phone tab Routine", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Class routine")).toMatchObject({
      href: "/dashboard/class-routine",
    });
    expect(STUDENT_TABS.find((tab) => tab.label === "Routine")?.href).toBe(
      "/dashboard/class-routine",
    );
  });

  it("links the student's My subjects, in the menu and the phone's More (S-02)", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "My subjects")).toMatchObject({
      href: "/dashboard/subjects",
    });
    expect(
      STUDENT_MORE.find((item) => item.label === "My subjects")?.href,
    ).toBe("/dashboard/subjects");
    expect(currentLinkHref("student", "/dashboard/subjects")).toBe(
      "/dashboard/subjects",
    );
  });

  it("links the student's Exam routine, in the menu and the phone's More (S-05)", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Exam routine")).toMatchObject({
      href: "/dashboard/exam-routine",
    });
    expect(
      STUDENT_MORE.find((item) => item.label === "Exam routine")?.href,
    ).toBe("/dashboard/exam-routine");
    expect(currentLinkHref("student", "/dashboard/exam-routine")).toBe(
      "/dashboard/exam-routine",
    );
  });

  it("links the student's Attendance, in the menu and the phone's More (S-10)", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Attendance")).toMatchObject({
      href: "/dashboard/attendance",
    });
    expect(STUDENT_MORE.find((item) => item.label === "Attendance")?.href).toBe(
      "/dashboard/attendance",
    );
    expect(currentLinkHref("student", "/dashboard/attendance")).toBe(
      "/dashboard/attendance",
    );
  });

  it("marks only the longest matching link current: Class routine, not Dashboard", () => {
    expect(currentLinkHref("student", "/dashboard/class-routine")).toBe(
      "/dashboard/class-routine",
    );
    expect(currentLinkHref("student", "/dashboard")).toBe("/dashboard");
    // A page with no link of its own keeps Dashboard current.
    expect(currentLinkHref("student", "/dashboard/profile")).toBe("/dashboard");
    expect(currentLinkHref("admin", "/admin/routines/class-routine")).toBe(
      undefined,
    );
  });
});

describe("the Examination menus (PRD §4.1; A-18, A-19, A-20, A-25)", () => {
  const examination = (role: "admin" | "teacher") =>
    groupsOf(role).find((group) => group.label === "Examination");
  const labelsOf = (role: Role) =>
    NAV[role].flatMap((section) => [
      section.label,
      ...section.items.flatMap((item) => [
        item.label,
        ...(item.kind === "group"
          ? item.items.map((child) => child.label)
          : []),
      ]),
    ]);

  it("gives the admin Type, Marks Grade, Exam Assign, Marks Register and Settings, all built", () => {
    expect(examination("admin")?.items).toEqual([
      { label: "Type", href: "/admin/examination/exam-types" },
      { label: "Marks Grade", href: "/admin/examination/marks-grades" },
      { label: "Exam Assign", href: "/admin/examination/exam-assign" },
      {
        label: "Marks Register",
        href: "/admin/examination/marks-register",
      },
      { label: "Settings", href: "/admin/examination/settings" },
    ]);
  });

  it("leaves Results, Marksheet and Merit list out of the admin's menu", () => {
    const labels = labelsOf("admin");
    for (const label of [
      "Results",
      "Marksheet",
      "Merit list",
      "Exam settings",
    ]) {
      expect(labels).not.toContain(label);
    }
  });

  it.each([
    ["/admin/examination/exam-types", "/admin/examination/exam-types"],
    ["/admin/examination/marks-grades", "/admin/examination/marks-grades"],
    ["/admin/examination/marks-grades/new", "/admin/examination/marks-grades"],
    [
      "/admin/examination/marks-grades/7/edit",
      "/admin/examination/marks-grades",
    ],
    ["/admin/examination/exam-assign", "/admin/examination/exam-assign"],
    ["/admin/examination/exam-assign/new", "/admin/examination/exam-assign"],
    [
      "/admin/examination/exam-assign/12/edit",
      "/admin/examination/exam-assign",
    ],
    ["/admin/examination/settings", "/admin/examination/settings"],
    ["/admin/examination/marks-register", "/admin/examination/marks-register"],
    [
      "/admin/examination/marks-register/new",
      "/admin/examination/marks-register",
    ],
    [
      "/admin/examination/marks-register/4/edit",
      "/admin/examination/marks-register",
    ],
  ])("opens the group on %s with %s current", (pathname, current) => {
    const group = examination("admin");
    expect(group && isGroupActive(group, pathname)).toBe(true);
    expect(group && currentChildHref(group, pathname)).toBe(current);
  });

  it("gives the teacher Examination ▸ Marks Register after Routines", () => {
    expect(examination("teacher")?.items).toEqual([
      {
        label: "Marks Register",
        href: "/teacher/examination/marks-register",
      },
    ]);
  });

  it.each([
    "/teacher/examination/marks-register",
    "/teacher/examination/marks-register/new",
    "/teacher/examination/marks-register/4/edit",
  ])(
    "opens the teacher's group on %s with Marks Register current",
    (pathname) => {
      const group = examination("teacher");
      expect(group && isGroupActive(group, pathname)).toBe(true);
      expect(group && currentChildHref(group, pathname)).toBe(
        "/teacher/examination/marks-register",
      );
    },
  );

  it("links the student's Marksheet and the phone tab Results (S-09)", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Marksheet")).toMatchObject({
      href: "/dashboard/marksheet",
    });
    expect(STUDENT_TABS.find((tab) => tab.label === "Results")?.href).toBe(
      "/dashboard/marksheet",
    );
    expect(currentLinkHref("student", "/dashboard/marksheet")).toBe(
      "/dashboard/marksheet",
    );
  });

  it("moves the teacher's Marksheet and Merit List into Reports ▸ Report", () => {
    const reports = NAV.teacher.find((section) => section.label === "Reports");
    expect(reports?.items).toEqual([
      expect.objectContaining({
        kind: "group",
        label: "Report",
        items: [{ label: "Marksheet" }, { label: "Merit List" }],
      }),
    ]);
    expect(NAV.teacher.map((section) => section.label)).not.toContain("Exams");
    const labels = labelsOf("teacher");
    expect(labels.filter((label) => label === "Marksheet")).toHaveLength(1);
    expect(labels.filter((label) => label === "Marks Register")).toHaveLength(
      1,
    );
  });
});

describe("the Homeworks menus (Homework 2.png; A-26-A-30, T-10, T-11, S-06)", () => {
  const homeworks = (role: "admin" | "teacher") =>
    groupsOf(role).find((group) => group.label === "Homeworks");
  const labelsOf = (role: Role) =>
    NAV[role].flatMap((section) =>
      section.items.flatMap((item) => [
        item.label,
        ...(item.kind === "group"
          ? item.items.map((child) => child.label)
          : []),
      ]),
    );

  it.each(["admin", "teacher"] as const)(
    "gives the %s Homeworks, Question Group and Question List, all built",
    (role) => {
      expect(homeworks(role)?.items).toEqual([
        { label: "Homeworks", href: `/${role}/homework` },
        { label: "Question Group", href: `/${role}/homework/question-groups` },
        { label: "Question List", href: `/${role}/homework/questions` },
      ]);
    },
  );

  it("puts the admin's Homeworks after Examination, as designed", () => {
    const academics = NAV.admin.find(
      (section) => section.label === "Academics",
    );
    expect(academics?.items.map((item) => item.label)).toEqual([
      "Academic",
      "Routines",
      "Examination",
      "Homeworks",
    ]);
  });

  it("drops the teacher's old Submissions item and the admin's Question bank", () => {
    expect(labelsOf("teacher")).not.toContain("Submissions");
    expect(labelsOf("admin")).not.toContain("Question bank");
    expect(labelsOf("admin")).not.toContain("Question groups");
  });

  it.each(["admin", "teacher"] as const)(
    "keeps the right %s item current on every homework page",
    (role) => {
      const group = homeworks(role);
      if (!group) throw new Error("no Homeworks group");
      const base = `/${role}/homework`;
      for (const [pathname, current] of [
        [base, base],
        [`${base}/new`, base],
        [`${base}/7/edit`, base],
        [`${base}/7/submissions`, base],
        [`${base}/question-groups`, `${base}/question-groups`],
        [`${base}/questions`, `${base}/questions`],
        [`${base}/questions/new`, `${base}/questions`],
        [`${base}/questions/3/edit`, `${base}/questions`],
      ] as const) {
        expect(isGroupActive(group, pathname)).toBe(true);
        expect(currentChildHref(group, pathname)).toBe(current);
      }
    },
  );

  it("links the student's Homework and the phone tab Homework (S-06)", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Homework")).toMatchObject({
      href: "/dashboard/homework",
    });
    expect(STUDENT_TABS.find((tab) => tab.label === "Homework")?.href).toBe(
      "/dashboard/homework",
    );
    expect(currentLinkHref("student", "/dashboard/homework/5")).toBe(
      "/dashboard/homework",
    );
  });
});

describe("the Attendance menus (Daily Attendance 2.png; A-37-A-39, T-03, T-15)", () => {
  it.each(["admin", "teacher"] as const)(
    "gives the %s Daily Attendance, Subject Attendance, Daily Attendance Report",
    (role) => {
      const attendance = groupsOf(role).find(
        (group) => group.label === "Attendance",
      );
      expect(attendance?.items).toEqual([
        { label: "Daily Attendance", href: `/${role}/attendance/daily` },
        { label: "Subject Attendance", href: `/${role}/attendance/subject` },
        {
          label: "Daily Attendance Report",
          href: `/${role}/attendance/report`,
        },
      ]);
    },
  );
});

describe("the Leave menus (Leave Type 2.png; A-40-A-42, S-07, S-08)", () => {
  it("gives the admin Leave ▸ Type, Request Log, after Attendance in Students", () => {
    const students = NAV.admin.find((section) => section.label === "Students");
    expect(students?.items.map((item) => item.label)).toEqual([
      "Student Info",
      "Online admission",
      "Attendance",
      "Leave",
    ]);
    const leave = groupsOf("admin").find((group) => group.label === "Leave");
    expect(leave?.items).toEqual([
      { label: "Type", href: "/admin/leave/types" },
      { label: "Request Log", href: "/admin/leave/requests" },
    ]);
  });

  it("keeps Request Log current on its Add and Edit pages", () => {
    const leave = groupsOf("admin").find((group) => group.label === "Leave");
    if (!leave) throw new Error("no Leave group");
    for (const pathname of [
      "/admin/leave/requests",
      "/admin/leave/requests/new",
      "/admin/leave/requests/7/edit",
    ]) {
      expect(isGroupActive(leave, pathname)).toBe(true);
      expect(currentChildHref(leave, pathname)).toBe("/admin/leave/requests");
    }
    expect(currentChildHref(leave, "/admin/leave/types")).toBe(
      "/admin/leave/types",
    );
  });

  it("gives the teacher no Leave menu (student leave only, OQ-22)", () => {
    const labels = NAV.teacher.flatMap((section) =>
      section.items.flatMap((item) =>
        item.kind === "group"
          ? [item.label, ...item.items.map((child) => child.label)]
          : [item.label],
      ),
    );
    expect(labels.filter((label) => /leave/i.test(label))).toEqual([]);
  });

  it("links the student's Leave, in the menu and the phone's More, current on its pages", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Leave")).toMatchObject({
      kind: "link",
      href: "/dashboard/leave",
    });
    expect(STUDENT_MORE.find((item) => item.label === "Leave")?.href).toBe(
      "/dashboard/leave",
    );
    for (const pathname of [
      "/dashboard/leave",
      "/dashboard/leave/new",
      "/dashboard/leave/12",
    ]) {
      expect(currentLinkHref("student", pathname)).toBe("/dashboard/leave");
    }
  });
});

describe("the student's Fees (S-04)", () => {
  it("links Fees in the menu and the phone's More, current on its page", () => {
    const links = NAV.student.flatMap((section) => section.items);
    expect(links.find((item) => item.label === "Fees")).toMatchObject({
      kind: "link",
      href: "/dashboard/fees",
    });
    expect(STUDENT_MORE.find((item) => item.label === "Fees")?.href).toBe(
      "/dashboard/fees",
    );
    expect(currentLinkHref("student", "/dashboard/fees")).toBe(
      "/dashboard/fees",
    );
  });

  it("leaves the teacher's Due fees unavailable (T-14 is not built)", () => {
    const links = NAV.teacher.flatMap((section) => section.items);
    const dueFees = links.find((item) => item.label === "Due fees");
    expect(dueFees).toBeDefined();
    expect(dueFees?.kind === "link" ? dueFees.href : "a group").toBeUndefined();
  });
});

describe("the Online admission menu (A-35)", () => {
  it("links Applications; Admission fees stays unavailable", () => {
    const admission = groupsOf("admin").find(
      (group) => group.label === "Online admission",
    );
    expect(admission?.items).toEqual([
      { label: "Applications", href: "/admin/online-admission" },
      { label: "Admission fees" },
    ]);
  });

  it("keeps Applications current on an application's View page", () => {
    const admission = groupsOf("admin").find(
      (group) => group.label === "Online admission",
    );
    if (!admission) throw new Error("no Online admission group");
    for (const pathname of [
      "/admin/online-admission",
      "/admin/online-admission/12",
    ]) {
      expect(isGroupActive(admission, pathname)).toBe(true);
      expect(currentChildHref(admission, pathname)).toBe(
        "/admin/online-admission",
      );
    }
  });

  it("gives the teacher no Online admission menu", () => {
    expect(
      groupsOf("teacher").some((group) => group.label === "Online admission"),
    ).toBe(false);
  });
});

describe("the Fees menu (Fees Group 2.png; A-43 to A-46, A-56, A-57)", () => {
  const fees = groupsOf("admin").find((group) => group.label === "Fees");

  it("lists Group, Type, Master, Assign and Collect, all built", () => {
    expect(fees?.items).toEqual([
      { label: "Group", href: "/admin/fees/groups" },
      { label: "Type", href: "/admin/fees/types" },
      { label: "Master", href: "/admin/fees/masters" },
      { label: "Assign", href: "/admin/fees/assign" },
      { label: "Collect", href: "/admin/fees/collect" },
    ]);
  });

  it.each(["/admin/fees/collect", "/admin/fees/collect/12"])(
    "opens on %s, with Collect current",
    (pathname) => {
      expect(fees && isGroupActive(fees, pathname)).toBe(true);
      expect(fees && currentChildHref(fees, pathname)).toBe(
        "/admin/fees/collect",
      );
    },
  );

  it.each([
    "/admin/fees/assign",
    "/admin/fees/assign/new",
    "/admin/fees/assign/7/edit",
  ])("opens on %s, with Assign current", (pathname) => {
    expect(fees && isGroupActive(fees, pathname)).toBe(true);
    expect(fees && currentChildHref(fees, pathname)).toBe("/admin/fees/assign");
  });

  it("has no Due fees and no Discount items", () => {
    const labels = fees?.items.map((item) => item.label) ?? [];
    expect(labels.some((label) => /due|discount/i.test(label))).toBe(false);
  });

  it.each(["/admin/fees/groups", "/admin/fees/types", "/admin/fees/masters"])(
    "opens on %s, with that page current",
    (pathname) => {
      expect(fees && isGroupActive(fees, pathname)).toBe(true);
      expect(fees && currentChildHref(fees, pathname)).toBe(pathname);
    },
  );

  it.each(["/admin/fees/masters/new", "/admin/fees/masters/7/edit"])(
    "opens on %s, with Master current",
    (pathname) => {
      expect(fees && isGroupActive(fees, pathname)).toBe(true);
      expect(fees && currentChildHref(fees, pathname)).toBe(
        "/admin/fees/masters",
      );
    },
  );

  it("sits in the Finance section, and only the admin has it", () => {
    const section = NAV.admin.find((s) =>
      s.items.some((item) => item.kind === "group" && item.label === "Fees"),
    );
    expect(section?.label).toBe("Finance");
    for (const role of ["teacher", "student"] as const) {
      expect(groupsOf(role).some((group) => group.label === "Fees")).toBe(
        false,
      );
    }
  });
});

describe("the admin's Reports menu (Due Fees 2.png; A-60, A-61)", () => {
  const report = groupsOf("admin").find((group) => group.label === "Report");

  it("is Reports ▸ Report ▸ Due Fees, Fees Collection, right after Finance", () => {
    expect(report?.items).toEqual([
      { label: "Due Fees", href: "/admin/reports/due-fees" },
      { label: "Fees Collection", href: "/admin/reports/fees-collection" },
    ]);
    const labels = NAV.admin.map((section) => section.label);
    expect(labels.indexOf("Reports")).toBe(labels.indexOf("Finance") + 1);
    expect(
      NAV.admin
        .find((section) => section.label === "Reports")
        ?.items.map((item) => item.label),
    ).toEqual(["Report"]);
  });

  it.each(["/admin/reports/due-fees", "/admin/reports/fees-collection"])(
    "opens on %s, with that page current and no other group open",
    (pathname) => {
      expect(report && isGroupActive(report, pathname)).toBe(true);
      expect(report && currentChildHref(report, pathname)).toBe(pathname);
      expect(
        groupsOf("admin")
          .filter((group) => isGroupActive(group, pathname))
          .map((group) => group.label),
      ).toEqual(["Report"]);
    },
  );

  it("leaves the teacher's Report and Due fees as they were (T-14 is not built)", () => {
    const teacherReport = groupsOf("teacher").find(
      (group) => group.label === "Report",
    );
    expect(teacherReport?.items).toEqual([
      { label: "Marksheet" },
      { label: "Merit List" },
    ]);
  });
});
