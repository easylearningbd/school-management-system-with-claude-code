// Seed: the first admin and teacher accounts (PRD §2.1), the first
// academic session, the examination, leave and fees defaults. Run: npm run db:seed
// Safe to rerun (CLAUDE.md §2): an email that already exists is skipped. Its
// row is never updated and its password is never reset.
// With SEED_DEMO=true it also inserts the designs' example data, insert-only.
import { existsSync } from "node:fs";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  slotClash,
  type SlotTimes,
} from "@/features/academic/time-schedules/rules";
import { phoneDigits } from "@/features/students/guardians/rules";
import { seedExamSetup } from "./seed-exam";
import { seedFeesSetup } from "./seed-fees";
import { seedLeaveTypes } from "./seed-leave";

type StaffRole = "admin" | "teacher";

type StaffSeed = {
  name: string;
  email: string;
  role: StaffRole;
  passwordEnv: "SEED_ADMIN_PASSWORD" | "SEED_TEACHER_PASSWORD";
};

const STAFF: readonly StaffSeed[] = [
  {
    name: "Admin One",
    email: "admin1@school.test",
    role: "admin",
    passwordEnv: "SEED_ADMIN_PASSWORD",
  },
  {
    name: "Admin Two",
    email: "admin2@school.test",
    role: "admin",
    passwordEnv: "SEED_ADMIN_PASSWORD",
  },
  {
    name: "Teacher One",
    email: "teacher1@school.test",
    role: "teacher",
    passwordEnv: "SEED_TEACHER_PASSWORD",
  },
  {
    name: "Teacher Two",
    email: "teacher2@school.test",
    role: "teacher",
    passwordEnv: "SEED_TEACHER_PASSWORD",
  },
];

// The first academic session. There is no screen to add sessions yet
// (OQ-26); "2026" is the year every design shows.
const FIRST_SESSION = "2026";
// A past session, so the admin's session switcher has something to switch to.
const DEMO_PAST_SESSION = "2025";

// The example rows of Class.png, Section.png and Shift.png.
const DEMO_CLASSES = ["One", "Two", "Three"] as const;
const DEMO_SECTIONS = ["A", "B"] as const;
const DEMO_SHIFTS = ["1st", "2nd", "3rd"] as const;
// Class Setup.png: every demo class has sections A and B.
const DEMO_CLASS_SETUP_SECTIONS = ["A", "B"] as const;
// Two rows of Subject.png. The code is unique, so it is the upsert key.
const DEMO_SUBJECTS = [
  {
    code: "MATH-101",
    name: "Advanced Mathematics & Statistics",
    category: "MANDATORY",
    type: "THEORY",
  },
  {
    code: "PHY-201",
    name: "Physics: Mechanics & Thermodynamics",
    category: "MANDATORY",
    type: "PRACTICAL",
  },
] as const;
// Three rows of Class Room.png. Room No is unique, so it is the upsert key.
const DEMO_CLASS_ROOMS = [
  { roomNo: "101", capacity: 45 },
  { roomNo: "102", capacity: 45 },
  { roomNo: "201", capacity: 35 },
] as const;

// Six rows of Time Schedule.png: three class periods, three exam sittings.
const DEMO_TIME_SLOTS: readonly SlotTimes[] = [
  { type: "CLASS", startTime: "07:30", endTime: "08:00" },
  { type: "CLASS", startTime: "13:15", endTime: "14:00" },
  { type: "CLASS", startTime: "14:00", endTime: "14:45" },
  { type: "EXAM", startTime: "10:00", endTime: "10:59" },
  { type: "EXAM", startTime: "11:00", endTime: "11:59" },
  { type: "EXAM", startTime: "12:00", endTime: "12:59" },
];

// The eight rows of Student Category 2.png, in its order.
const DEMO_STUDENT_CATEGORIES = [
  "Merit Scholar (Top 5% Academic Honors)",
  "STEM & Robotics Advanced Track",
  "Athletic & Sports Distinction",
  "General Day Scholar",
  "Special Educational Needs (SEN Support)",
  "Sibling & Community Concession",
  "Regular",
  "Irregular",
] as const;

// The first five rows of Guardian List.png, without photos; the designs'
// emails moved to school.test. The phone's digits are unique: the upsert key.
const DEMO_GUARDIANS = [
  {
    name: "Noah Bishop",
    phone: "+1 (202) 555-0134",
    email: "guardian34@school.test",
    address: "House 112, Road 11, Banani, Dhaka",
  },
  {
    name: "Hugo Dixon",
    phone: "+1 (202) 555-0140",
    email: "guardian40@school.test",
    address: "House 130, Road 5, Banani, Dhaka",
  },
  {
    name: "Caleb Pierce",
    phone: "+1 (202) 555-0137",
    email: "guardian37@school.test",
    address: "House 121, Road 2, Banani, Dhaka",
  },
  {
    name: "Gavin Warren",
    phone: "+1 (202) 555-0138",
    email: "guardian38@school.test",
    address: "House 124, Road 3, Banani, Dhaka",
  },
  {
    name: "Isaac Hudson",
    phone: "+1 (202) 555-0136",
    email: "guardian36@school.test",
    address: "House 118, Road 1, Banani, Dhaka",
  },
] as const;

// Expected problems (bad config) are reported without a stack trace.
class SeedError extends Error {}

/**
 * Inserts the demo rows that are missing. update: {} leaves a row that
 * already exists exactly as it is; the unique index ignores case, so an
 * existing "one" also counts as "One".
 */
async function seedDemo(prisma: PrismaClient): Promise<void> {
  const before = await demoCounts(prisma);
  await prisma.academicSession.upsert({
    where: { name: DEMO_PAST_SESSION },
    update: {},
    create: { name: DEMO_PAST_SESSION, isCurrent: false },
  });
  for (const name of DEMO_CLASSES) {
    await prisma.schoolClass.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  for (const name of DEMO_SECTIONS) {
    await prisma.section.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  for (const name of DEMO_SHIFTS) {
    await prisma.shift.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  await seedDemoClassSetups(prisma);
  for (const subject of DEMO_SUBJECTS) {
    await prisma.subject.upsert({
      where: { code: subject.code },
      update: {},
      create: subject,
    });
  }
  for (const room of DEMO_CLASS_ROOMS) {
    await prisma.classRoom.upsert({
      where: { roomNo: room.roomNo },
      update: {},
      create: room,
    });
  }
  await seedDemoTimeSlots(prisma);
  for (const name of DEMO_STUDENT_CATEGORIES) {
    await prisma.studentCategory.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  for (const guardian of DEMO_GUARDIANS) {
    const digits = phoneDigits(guardian.phone);
    await prisma.guardian.upsert({
      where: { phoneDigits: digits },
      update: {},
      create: { ...guardian, phoneDigits: digits },
    });
  }
  const after = await demoCounts(prisma);
  for (const table of Object.keys(after) as (keyof typeof after)[]) {
    console.log(`demo ${table}: inserted ${after[table] - before[table]}`);
  }
}

async function demoCounts(prisma: PrismaClient) {
  const [
    sessions,
    classes,
    sections,
    shifts,
    classSetups,
    subjects,
    classRooms,
    timeSlots,
    studentCategories,
    guardians,
  ] = await Promise.all([
    prisma.academicSession.count(),
    prisma.schoolClass.count(),
    prisma.section.count(),
    prisma.shift.count(),
    prisma.classSetup.count(),
    prisma.subject.count(),
    prisma.classRoom.count(),
    prisma.timeSchedule.count(),
    prisma.studentCategory.count(),
    prisma.guardian.count(),
  ]);
  return {
    sessions,
    classes,
    sections,
    shifts,
    classSetups,
    subjects,
    classRooms,
    timeSlots,
    studentCategories,
    guardians,
  };
}

/**
 * The first session, so every session-scoped page has one to work in
 * (BR-G4). It becomes current only when no session is: one row at most has
 * is_current = true. An existing row is left exactly as it is.
 */
async function seedFirstSession(prisma: PrismaClient): Promise<void> {
  const existing = await prisma.academicSession.findUnique({
    where: { name: FIRST_SESSION },
    select: { id: true },
  });
  if (existing) {
    console.log(`skipped session ${FIRST_SESSION} (already exists)`);
    return;
  }
  const current = await prisma.academicSession.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });
  await prisma.academicSession.upsert({
    where: { name: FIRST_SESSION },
    update: {},
    create: { name: FIRST_SESSION, isCurrent: current === null },
  });
  console.log(
    `created session ${FIRST_SESSION}${current === null ? " (current)" : ""}`,
  );
}

/**
 * One, Two and Three get sections A and B, in that order, so the list
 * (newest first) shows Three, Two, One as Class Setup.png does. A class that
 * already has a setup keeps it as it is; a missing class or section is
 * skipped.
 */
async function seedDemoClassSetups(prisma: PrismaClient): Promise<void> {
  const sections = await prisma.section.findMany({
    where: { name: { in: [...DEMO_CLASS_SETUP_SECTIONS] } },
    select: { id: true },
  });
  if (sections.length !== DEMO_CLASS_SETUP_SECTIONS.length) return;
  for (const name of DEMO_CLASSES) {
    const schoolClass = await prisma.schoolClass.findUnique({
      where: { name },
      select: { id: true },
    });
    if (!schoolClass) continue;
    await prisma.classSetup.upsert({
      where: { classId: schoolClass.id },
      update: {},
      create: {
        classId: schoolClass.id,
        sections: {
          create: sections.map((section) => ({ sectionId: section.id })),
        },
      },
    });
  }
}

/**
 * The demo time slots that fit (BR-A5): a slot that is already there, or
 * that would overlap a saved slot of its type, is skipped. Nothing saved is
 * changed.
 */
async function seedDemoTimeSlots(prisma: PrismaClient): Promise<void> {
  for (const slot of DEMO_TIME_SLOTS) {
    const saved = await prisma.timeSchedule.findMany({
      where: { type: slot.type },
      select: { id: true, type: true, startTime: true, endTime: true },
    });
    if (slotClash(slot, saved) === null) {
      await prisma.timeSchedule.create({ data: slot });
    }
  }
}

async function main(): Promise<void> {
  // auth.ts and db.ts read env vars when imported, so load .env first and
  // import them afterwards. Variables already set (CI, tests) take precedence.
  if (existsSync(".env")) process.loadEnvFile(".env");
  const { auth } = await import("@/lib/auth");
  const { prisma } = await import("@/lib/db");

  try {
    // Better Auth's own context: the same hasher, id format and password
    // limits that sign-up uses, so seeded accounts sign in like any other.
    const ctx = await auth.$context;
    const { minPasswordLength, maxPasswordLength } = ctx.password.config;

    // Check every password before writing anything. Values are never printed.
    const passwords = new Map<StaffSeed["passwordEnv"], string>();
    for (const envName of new Set(STAFF.map((s) => s.passwordEnv))) {
      const value = process.env[envName] ?? "";
      if (
        value.length < minPasswordLength ||
        value.length > maxPasswordLength
      ) {
        throw new SeedError(
          `${envName} must be ${minPasswordLength}-${maxPasswordLength} characters (set it in .env).`,
        );
      }
      passwords.set(envName, value);
    }

    let created = 0;
    let skipped = 0;
    for (const staff of STAFF) {
      const email = staff.email.toLowerCase();
      const userId = ctx.generateId({ model: "user" });
      const accountId = ctx.generateId({ model: "account" });
      if (!userId || !accountId) {
        throw new SeedError(
          "Better Auth is set to let the database generate ids; the seed needs app-generated ids.",
        );
      }
      const password = passwords.get(staff.passwordEnv);
      if (password === undefined)
        throw new SeedError(`${staff.passwordEnv} was not checked.`);

      // update: {} means an existing user comes back exactly as it is. The
      // user and its credential account are created together or not at all.
      const user = await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          id: userId,
          name: staff.name,
          email,
          role: staff.role,
          emailVerified: false,
          accounts: {
            create: {
              id: accountId,
              providerId: "credential",
              // Better Auth uses the user id as the credential account id.
              accountId: userId,
              password: await ctx.password.hash(password),
            },
          },
        },
        select: { id: true, role: true },
      });

      if (user.id === userId) {
        created += 1;
        console.log(`created ${email} (${staff.role})`);
      } else {
        skipped += 1;
        const roleNote =
          user.role === staff.role
            ? ""
            : `; its role is "${user.role}", left unchanged`;
        console.log(`skipped ${email} (already exists${roleNote})`);
      }
    }

    console.log(`Seed finished: created ${created} / skipped ${skipped}`);

    await seedFirstSession(prisma);

    // Base data (seed-exam.ts): the exam types, grading scale and pass mark.
    const exam = await seedExamSetup(prisma);
    console.log(
      `exam types: inserted ${exam.examTypes} / marks grades: inserted ${exam.marksGrades} / settings: inserted ${exam.settings}`,
    );

    // Base data (seed-leave.ts): the student leave types.
    const leaveTypes = await seedLeaveTypes(prisma);
    console.log(`leave types: inserted ${leaveTypes}`);

    // Base data (seed-fees.ts): the fees groups and fees types.
    const fees = await seedFeesSetup(prisma);
    console.log(
      `fees groups: inserted ${fees.groups} / fees types: inserted ${fees.types}`,
    );
    for (const name of fees.skippedTypes) {
      console.log(
        `skipped fees type "${name}" (its code is used by another fees type)`,
      );
    }

    if (process.env.SEED_DEMO === "true") await seedDemo(prisma);
    else console.log("Demo data skipped (set SEED_DEMO=true to add it)");
  } finally {
    // The MariaDB pool keeps Node running until it is closed.
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof SeedError)
    console.error(`Seed failed: ${error.message}`);
  else console.error("Seed failed:", error);
  process.exitCode = 1;
});
