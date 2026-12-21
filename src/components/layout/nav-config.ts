// Sidebar navigation per role, as the shell designs list it
// (docs/design/screens/*-shell-*.html). Only entries with an href are built;
// the rest are shown as in the design but disabled until their phase. A group
// item is built when it is given as [label, href].
// The admin's Students section follows PRD §4.1 and the screenshots instead
// (Student Category 2.png): Student Info ▸ Students, Guardian, Student
// Category, Promote Students. Inactive Students is out of scope (PRD §10.1).
// The teacher's Students section follows Teacher Dashboard/Guardian List.png:
// Student Info ▸ Students, Guardian, then Attendance. Website Setup and
// Gallery are left out (OQ-5). The teacher's routines sit in a Routines
// group like the admin's (Class routine, Exam routine), in place of "My
// routine" and the Exams section's Exam routine.
// Examination follows PRD §4.1: the admin's group is Type, Marks Grade,
// Exam Assign, Marks Register, Settings (Results, Marksheet and Merit list
// are not in it); the teacher has Examination ▸ Marks Register in Teaching
// and a Reports section with Report ▸ Marksheet, Merit List.
// Homework follows Homework 2.png: admins and teachers have Homeworks ▸
// Homeworks, Question Group, Question List (OQ-11: teachers as admins),
// after Examination.
// Attendance follows Daily Attendance 2.png: admins and teachers have
// Attendance ▸ Daily Attendance, Subject Attendance, Daily Attendance
// Report (OQ-21: teachers as admins); students have Attendance (S-10), in
// the menu and the phone's More.
// Leave follows Leave Type 2.png: admins have Leave ▸ Type, Request Log;
// students have Leave (S-07), in the menu and the phone's More. Teachers
// have no Leave menu (student leave only, OQ-22).
// Fees follows Fees Group 2.png: admins have Finance ▸ Fees ▸ Group, Type,
// Master, Assign, Collect (the search and a student's details). Due Fees
// belongs under Reports (PRD §4.1), and the design's Discount Setup,
// Special Discount and Discount Report are out of scope (PRD §10.1). Students
// have Fees (S-04), in the menu and the phone's More.
// Reports follow Due Fees 2.png: after Finance, admins have Reports ▸
// Report ▸ Due Fees, Fees Collection. The design's other Report items have
// no page and are left out (OQ-20).
import {
  BookOpen,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarX,
  ClipboardList,
  FileText,
  Globe,
  GraduationCap,
  House,
  LayoutDashboard,
  NotebookPen,
  School,
  Settings,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ACADEMIC_PATH, MY_SUBJECTS_PATH } from "@/features/academic/entities";
import {
  ATTENDANCE_PATH,
  STUDENT_ATTENDANCE_PATH,
} from "@/features/attendance/entities";
import { DASHBOARD_PATH, type Role } from "@/features/auth/rules";
import {
  EXAMINATION_PATH,
  MARKS_REGISTER_PATH,
  MARKSHEET_PATH,
} from "@/features/examination/entities";
import {
  CLASS_ROUTINE_PATH,
  EXAM_ROUTINE_PATH,
} from "@/features/routines/entities";
import {
  HOMEWORK_PATH,
  QUESTION_GROUP_PATH,
  QUESTION_PATH,
} from "@/features/homework/entities";
import { ADMISSION_PATH } from "@/features/admission/entities";
import { FEES_PATH } from "@/features/fees/entities";
import { LEAVE_PATH } from "@/features/leave/entities";
import { REPORTS_PATH } from "@/features/reports/entities";
import { STAFF_PATH } from "@/features/staff/entities";
import {
  STUDENTS_PATH,
  TEACHER_STUDENTS_PATH,
} from "@/features/students/entities";

export type NavLink = {
  kind: "link";
  label: string;
  icon: LucideIcon;
  href?: string;
};

export type NavGroup = {
  kind: "group";
  label: string;
  icon: LucideIcon;
  items: readonly { label: string; href?: string }[];
};

export type NavSection = {
  /** Overline above the section; the first section has none. */
  label?: string;
  items: readonly (NavLink | NavGroup)[];
};

const link = (label: string, icon: LucideIcon, href?: string): NavLink => ({
  kind: "link",
  label,
  icon,
  href,
});

const group = (
  label: string,
  icon: LucideIcon,
  items: readonly (string | readonly [label: string, href: string])[],
): NavGroup => ({
  kind: "group",
  label,
  icon,
  items: items.map((item) =>
    typeof item === "string"
      ? { label: item }
      : { label: item[0], href: item[1] },
  ),
});

/**
 * Whether `href` is the page shown, or a page under it: Class Setup stays
 * current on /class-setup/new and /class-setup/7/edit.
 */
export function isCurrentPage(
  href: string | undefined,
  pathname: string,
): boolean {
  if (href === undefined) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Whether one of the group's pages is shown. The sidebar then draws the
 * group active and opens it, whichever group it is (PRD §4.1).
 */
export function isGroupActive(group: NavGroup, pathname: string): boolean {
  return group.items.some((child) => isCurrentPage(child.href, pathname));
}

/**
 * The group's page that is shown: the longest href that matches, so
 * Student Category (/admin/students/categories) is current on its page,
 * not Students (/admin/students) as well. undefined when none matches.
 */
export function currentChildHref(
  group: NavGroup,
  pathname: string,
): string | undefined {
  let current: string | undefined;
  for (const { href } of group.items) {
    if (
      href !== undefined &&
      isCurrentPage(href, pathname) &&
      href.length > (current?.length ?? -1)
    ) {
      current = href;
    }
  }
  return current;
}

/**
 * The plain link (not a group's page) that is current: the longest href
 * that matches, so the student's Class routine (/dashboard/class-routine)
 * is current on its page, not Dashboard (/dashboard) as well. undefined
 * when none matches.
 */
export function currentLinkHref(
  role: Role,
  pathname: string,
): string | undefined {
  let current: string | undefined;
  for (const item of NAV[role].flatMap((section) => section.items)) {
    if (
      item.kind === "link" &&
      item.href !== undefined &&
      isCurrentPage(item.href, pathname) &&
      item.href.length > (current?.length ?? -1)
    ) {
      current = item.href;
    }
  }
  return current;
}

/** Homeworks ▸ (Homework 2.png): the same pages in each editor area. */
function homeworkGroup(role: "admin" | "teacher"): NavGroup {
  return group("Homeworks", NotebookPen, [
    ["Homeworks", HOMEWORK_PATH[role]],
    ["Question Group", QUESTION_GROUP_PATH[role]],
    ["Question List", QUESTION_PATH[role]],
  ]);
}

/** Attendance ▸ (Daily Attendance 2.png): the same pages in each editor area. */
function attendanceGroup(role: "admin" | "teacher"): NavGroup {
  return group("Attendance", CalendarCheck, [
    ["Daily Attendance", ATTENDANCE_PATH[role].daily],
    ["Subject Attendance", ATTENDANCE_PATH[role].subject],
    ["Daily Attendance Report", ATTENDANCE_PATH[role].report],
  ]);
}

export const NAV: Record<Role, readonly NavSection[]> = {
  admin: [
    { items: [link("Dashboard", LayoutDashboard, DASHBOARD_PATH.admin)] },
    {
      label: "Academics",
      items: [
        group("Academic", School, [
          ["Classes", ACADEMIC_PATH.classes],
          ["Sections", ACADEMIC_PATH.sections],
          ["Shifts", ACADEMIC_PATH.shifts],
          ["Class rooms", ACADEMIC_PATH.classRooms],
          ["Class setup", ACADEMIC_PATH.classSetup],
          ["Subjects", ACADEMIC_PATH.subjects],
          ["Subject assign", ACADEMIC_PATH.subjectAssign],
          "Optional subjects",
          ["Time schedule", ACADEMIC_PATH.timeSchedules],
        ]),
        group("Routines", CalendarClock, [
          ["Class routine", CLASS_ROUTINE_PATH.admin],
          ["Exam routine", EXAM_ROUTINE_PATH.admin],
        ]),
        group("Examination", ClipboardList, [
          ["Type", EXAMINATION_PATH.examTypes],
          ["Marks Grade", EXAMINATION_PATH.marksGrades],
          ["Exam Assign", EXAMINATION_PATH.examAssign],
          ["Marks Register", MARKS_REGISTER_PATH.admin],
          ["Settings", EXAMINATION_PATH.settings],
        ]),
        homeworkGroup("admin"),
      ],
    },
    {
      label: "Students",
      items: [
        group("Student Info", GraduationCap, [
          ["Students", STUDENTS_PATH.students],
          ["Guardian", STUDENTS_PATH.guardians],
          ["Student Category", STUDENTS_PATH.categories],
          ["Promote Students", STUDENTS_PATH.promote],
        ]),
        group("Online admission", Globe, [
          ["Applications", ADMISSION_PATH.list],
          "Admission fees",
        ]),
        attendanceGroup("admin"),
        group("Leave", CalendarX, [
          ["Type", LEAVE_PATH.admin.types],
          ["Request Log", LEAVE_PATH.admin.requests],
        ]),
      ],
    },
    {
      label: "Finance",
      items: [
        group("Fees", Wallet, [
          ["Group", FEES_PATH.groups],
          ["Type", FEES_PATH.types],
          ["Master", FEES_PATH.masters],
          ["Assign", FEES_PATH.assign],
          ["Collect", FEES_PATH.collect],
        ]),
      ],
    },
    {
      label: "Reports",
      items: [
        group("Report", FileText, [
          ["Due Fees", REPORTS_PATH.dueFees],
          ["Fees Collection", REPORTS_PATH.feesCollection],
        ]),
      ],
    },
    {
      label: "Staff",
      items: [
        group("Staff", BriefcaseBusiness, [
          ["Staff", STAFF_PATH.staff],
          ["Departments", STAFF_PATH.departments],
          ["Designations", STAFF_PATH.designations],
        ]),
      ],
    },
    {
      label: "System",
      items: [
        group("Settings", Settings, ["School settings", "Academic sessions"]),
      ],
    },
  ],
  teacher: [
    { items: [link("Dashboard", LayoutDashboard, DASHBOARD_PATH.teacher)] },
    {
      label: "Teaching",
      items: [
        group("Routines", CalendarClock, [
          ["Class routine", CLASS_ROUTINE_PATH.teacher],
          ["Exam routine", EXAM_ROUTINE_PATH.teacher],
        ]),
        group("Examination", ClipboardList, [
          ["Marks Register", MARKS_REGISTER_PATH.teacher],
        ]),
        homeworkGroup("teacher"),
      ],
    },
    {
      label: "Students",
      items: [
        group("Student Info", GraduationCap, [
          ["Students", TEACHER_STUDENTS_PATH.students],
          ["Guardian", TEACHER_STUDENTS_PATH.guardians],
        ]),
        attendanceGroup("teacher"),
      ],
    },
    {
      label: "Reports",
      items: [group("Report", FileText, ["Marksheet", "Merit List"])],
    },
    { label: "Class teacher", items: [link("Due fees", Wallet)] },
    { label: "Account", items: [link("Profile", User)] },
  ],
  student: [
    {
      items: [
        link("Dashboard", LayoutDashboard, DASHBOARD_PATH.student),
        link("My subjects", BookOpen, MY_SUBJECTS_PATH.student),
        link("Class routine", CalendarClock, CLASS_ROUTINE_PATH.student),
        link("Attendance", CalendarCheck, STUDENT_ATTENDANCE_PATH),
        link("Homework", NotebookPen, HOMEWORK_PATH.student),
        link("Exam routine", CalendarDays, EXAM_ROUTINE_PATH.student),
        link("Marksheet", FileText, MARKSHEET_PATH.student),
        link("Fees", Wallet, FEES_PATH.studentFees),
        link("Leave", CalendarX, LEAVE_PATH.student.list),
        link("Profile", User),
      ],
    },
  ],
};

/** The student phone tab bar; everything else sits under "More". */
export const STUDENT_TABS: readonly NavLink[] = [
  link("Home", House, DASHBOARD_PATH.student),
  link("Routine", CalendarClock, CLASS_ROUTINE_PATH.student),
  link("Homework", NotebookPen, HOMEWORK_PATH.student),
  link("Results", FileText, MARKSHEET_PATH.student),
];

export const STUDENT_MORE: readonly NavLink[] = [
  link("My subjects", BookOpen, MY_SUBJECTS_PATH.student),
  link("Attendance", CalendarCheck, STUDENT_ATTENDANCE_PATH),
  link("Exam routine", CalendarDays, EXAM_ROUTINE_PATH.student),
  link("Fees", Wallet, FEES_PATH.studentFees),
  link("Leave", CalendarX, LEAVE_PATH.student.list),
  link("Profile", User),
];
