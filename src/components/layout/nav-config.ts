// Sidebar navigation per role, as the shell designs list it
// (docs/design/screens/*-shell-*.html). Only entries with an href are built;
// the rest are shown as in the design but disabled until their phase. A group
// item is built when it is given as [label, href].
import {
  Award,
  BookOpen,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarX,
  ClipboardList,
  FilePen,
  FileText,
  Globe,
  GraduationCap,
  House,
  LayoutDashboard,
  NotebookPen,
  School,
  Settings,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ACADEMIC_PATH } from "@/features/academic/entities";
import { DASHBOARD_PATH, type Role } from "@/features/auth/rules";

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
        group("Routines", CalendarClock, ["Class routine", "Exam routine"]),
        group("Homework", NotebookPen, [
          "Homework",
          "Question groups",
          "Question bank",
        ]),
        group("Examination", ClipboardList, [
          "Exam types",
          "Marks grades",
          "Exam assign",
          "Marks register",
          "Results",
          "Marksheet",
          "Merit list",
          "Exam settings",
        ]),
      ],
    },
    {
      label: "People",
      items: [
        group("Students", GraduationCap, [
          "Student list",
          "Add student",
          "Student categories",
          "Promote students",
        ]),
        group("Staff", BriefcaseBusiness, [
          "Staff list",
          "Add staff",
          "Departments",
          "Designations",
        ]),
        group("Attendance", CalendarCheck, [
          "Daily attendance",
          "Subject attendance",
          "Attendance report",
        ]),
        group("Leave", CalendarX, ["Leave types", "Leave requests"]),
        group("Online admission", Globe, ["Applications", "Admission fees"]),
      ],
    },
    {
      label: "Finance",
      items: [
        group("Fees", Wallet, [
          "Fees groups",
          "Fees types",
          "Fees masters",
          "Fees assign",
          "Collect fees",
          "Due fees",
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
        link("My students", Users),
        link("My routine", CalendarClock),
        group("Attendance", CalendarCheck, [
          "Take attendance",
          "Attendance report",
        ]),
        group("Homework", NotebookPen, ["Homework", "Submissions"]),
      ],
    },
    {
      label: "Exams",
      items: [
        link("Exam routine", CalendarDays),
        link("Marks register", FilePen),
        link("Marksheet", FileText),
        link("Merit list", Award),
      ],
    },
    { label: "Class teacher", items: [link("Due fees", Wallet)] },
    { label: "Account", items: [link("Profile", User)] },
  ],
  student: [
    {
      items: [
        link("Dashboard", LayoutDashboard, DASHBOARD_PATH.student),
        link("My subjects", BookOpen),
        link("Class routine", CalendarClock),
        link("Attendance", CalendarCheck),
        link("Homework", NotebookPen),
        link("Exam routine", CalendarDays),
        link("Marksheet", FileText),
        link("Fees", Wallet),
        link("Leave", CalendarX),
        link("Profile", User),
      ],
    },
  ],
};

/** The student phone tab bar; everything else sits under "More". */
export const STUDENT_TABS: readonly NavLink[] = [
  link("Home", House, DASHBOARD_PATH.student),
  link("Routine", CalendarClock),
  link("Homework", NotebookPen),
  link("Results", FileText),
];

export const STUDENT_MORE: readonly NavLink[] = [
  link("My subjects", BookOpen),
  link("Attendance", CalendarCheck),
  link("Exam routine", CalendarDays),
  link("Fees", Wallet),
  link("Leave", CalendarX),
  link("Profile", User),
];
