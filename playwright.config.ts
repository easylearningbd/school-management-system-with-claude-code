// End-to-end tests: a production build on port 3100 that talks to the TEST
// database only (CLAUDE.md §2: tests never use the dev database).
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "@playwright/test";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const TEST_DATABASE = "school_test";

// .env.test is copied over process.env before the server starts. `next start`
// also reads .env (the dev database), but never overrides a variable that is
// already set, so these values win.
Object.assign(process.env, parseEnv(readFileSync(".env.test", "utf8")));

const databaseName = new URL(
  process.env.DATABASE_URL ?? "mysql://missing/",
).pathname.slice(1);
if (databaseName !== TEST_DATABASE) {
  throw new Error(
    `e2e tests run only against the ${TEST_DATABASE} database; .env.test names "${databaseName}".`,
  );
}
if (process.env.BETTER_AUTH_URL !== BASE_URL) {
  throw new Error(`BETTER_AUTH_URL in .env.test must be ${BASE_URL}.`);
}
for (const key of ["SEED_ADMIN_PASSWORD", "SEED_TEACHER_PASSWORD"]) {
  if (!process.env[key]) throw new Error(`${key} is missing from .env.test.`);
}

// The test server stores uploads in their own folder, never in the dev one.
process.env.UPLOAD_DIR ??= "uploads-test";

// One new student per run, registered by the setup project. Workers inherit
// these from the runner, so every worker sees the same account.
process.env.E2E_RUN_ID ??= Date.now().toString(36);
process.env.E2E_STUDENT_PASSWORD ??= `Pw${randomBytes(9).toString("hex")}7`;
// The passwords of fees-collect's ZZ teacher and students (fees-collect-
// data.ts): fee-reports, a later project, signs in with them too.
process.env.E2E_FC_PASSWORD ??= `Pw${randomBytes(9).toString("hex")}`;
// The passwords of student-promotion's ZZ students.
process.env.E2E_PR_PASSWORD ??= `Pw${randomBytes(9).toString("hex")}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    // The installed Chrome, so no Playwright browser download is needed.
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /\.setup\.ts$/ },
    {
      name: "chrome",
      dependencies: ["setup"],
      testIgnore:
        /(class-setup|subject-assign|students|staff|class-routine|exam-routine|exam-assign|marks-register|student-subjects|homework|homework-submissions|attendance|leave|online-admission|fees-masters|fees-assign|fees-collect|fee-reports|student-promotion)\.spec\.ts$/,
    },
    // Class Setup adds and deletes classes and sections while the Class and
    // Section checklists count those rows for their pagination checks, so it
    // runs once they are done.
    {
      name: "chrome-after",
      dependencies: ["chrome"],
      testMatch: /class-setup\.spec\.ts$/,
    },
    // Subject Assign adds classes, sections, subjects and a Class Setup, which
    // all of the above count, so it runs last.
    {
      name: "chrome-last",
      dependencies: ["chrome-after"],
      testMatch: /subject-assign\.spec\.ts$/,
    },
    // Students adds classes, sections, a Class Setup, a shift, a category and
    // guardians, which the checklists above count, so it runs after them.
    {
      name: "chrome-students",
      dependencies: ["chrome-last"],
      testMatch: /students\.spec\.ts$/,
    },
    // Staff adds teachers, departments and designations, which Department,
    // Designation, Subject Assign and Students list or count, so it runs
    // after all of them.
    {
      name: "chrome-staff",
      dependencies: ["chrome-students"],
      testMatch: /staff\.spec\.ts$/,
    },
    // Class Routine adds a class, sections, shifts, subjects, rooms, staff and
    // a student, which every checklist above counts or lists, so it runs last.
    {
      name: "chrome-routine",
      dependencies: ["chrome-staff"],
      testMatch: /class-routine\.spec\.ts$/,
    },
    // Exam Routine adds the same kinds of records and two exam types, which
    // Exam Type counts, and reads the Exam slots, so it runs after all.
    {
      name: "chrome-exam-routine",
      dependencies: ["chrome-routine"],
      testMatch: /exam-routine\.spec\.ts$/,
    },
    // Exam Assign adds a class, sections, subjects, Subject Assign and three
    // exam types, which the checklists above count, so it runs after all.
    {
      name: "chrome-exam-assign",
      dependencies: ["chrome-exam-routine"],
      testMatch: /exam-assign\.spec\.ts$/,
    },
    // Marks Register adds a class, a section, subjects, exam assigns, an exam
    // type, a teacher and students with a login, which the checklists above
    // count, so it runs after all.
    {
      name: "chrome-marks-register",
      dependencies: ["chrome-exam-assign"],
      testMatch: /marks-register\.spec\.ts$/,
    },
    // My Subjects adds a class, sections, subjects, Subject Assign, two
    // teachers and students, which the checklists above count, so it runs
    // after all.
    {
      name: "chrome-student-subjects",
      dependencies: ["chrome-marks-register"],
      testMatch: /student-subjects\.spec\.ts$/,
    },
    // Homework adds question groups, a department, a designation and a
    // teacher, which the checklists above count, so it runs after all.
    {
      name: "chrome-homework",
      dependencies: ["chrome-student-subjects"],
      testMatch: /homework\.spec\.ts$/,
    },
    // Homework submissions adds a class, sections, subjects, a teacher,
    // students with a login, questions and homework that can't be deleted
    // once submitted (they stay in school_test), so it runs after all.
    {
      name: "chrome-homework-submissions",
      dependencies: ["chrome-homework"],
      testMatch: /homework-submissions\.spec\.ts$/,
    },
    // Attendance adds a class, sections, departments, a subject, a teacher
    // and students with a login, and attendance that can't be deleted (it
    // stays in school_test), so it runs after all.
    {
      name: "chrome-attendance",
      dependencies: ["chrome-homework-submissions"],
      testMatch: /attendance\.spec\.ts$/,
    },
    // Leave adds a class, a section, a department, a subject, a teacher,
    // students with a login, leave requests and ZZ A's attendance; ZZ
    // Student 1's approved request stays in school_test behind its Leave
    // attendance (which can't be deleted in the UI), so it runs after
    // attendance.
    {
      name: "chrome-leave",
      dependencies: ["chrome-attendance"],
      testMatch: /leave\.spec\.ts$/,
    },
    // Online admission adds a class and a section in a Class Setup (which
    // the Class, Section and Class Setup checks above count) and two
    // applications, and deletes them all again; it runs last.
    {
      name: "chrome-online-admission",
      dependencies: ["chrome-leave"],
      testMatch: /online-admission\.spec\.ts$/,
    },
    // Fees Master adds two fees groups and two fees types, which the Fees
    // Group and Fees Type checks above count and page through, and fees
    // masters in two sessions, and deletes them all again; it runs last.
    {
      name: "chrome-fees-masters",
      dependencies: ["chrome-online-admission"],
      testMatch: /fees-masters\.spec\.ts$/,
    },
    // Fees Assign adds a class, a section, two students, a teacher and the
    // fees group "ZZ Fees Group" with two types and fees masters, which the
    // checks above count; it deletes its fees records again (the class,
    // students and staff stay, like attendance.spec.ts and leave.spec.ts's).
    {
      name: "chrome-fees-assign",
      dependencies: ["chrome-fees-masters"],
      testMatch: /fees-assign\.spec\.ts$/,
    },
    // Fees Collect adds its own class, section, students, teacher, fees
    // group, types, fees masters and assign (named with the run id), and
    // payments, which are never deleted: they all stay in school_test. It
    // runs after fees-assign, whose checks count classes and fees.
    {
      name: "chrome-fees-collect",
      dependencies: ["chrome-fees-assign"],
      testMatch: /fees-collect\.spec\.ts$/,
    },
    // The admin fee reports (Due Fees, Fees Collection) read the fees,
    // payments and logins fees-collect left in this run, and change nothing.
    {
      name: "chrome-fee-reports",
      dependencies: ["chrome-fees-collect"],
      testMatch: /fee-reports\.spec\.ts$/,
    },
    // Promote Students makes its own classes, section and students (named
    // with the run id; they stay) and promotes two of them into 2027, which
    // that creates. It removes those promotions, enrollments and the 2027
    // session when it ends (promote-cleanup.ts), as academic-session.spec.ts
    // expects only 2026 and 2025. It runs last, so no other spec sees 2027.
    {
      name: "chrome-promote",
      dependencies: ["chrome-fee-reports"],
      testMatch: /student-promotion\.spec\.ts$/,
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `${BASE_URL}/login`,
    // Always a fresh server with the settings above, never one already running.
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
