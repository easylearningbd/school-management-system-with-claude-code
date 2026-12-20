// The fees defaults (PRD A-43, A-44): the designs' fees groups and a year of
// fees types. Base data, seeded on every run and not only with SEED_DEMO:
// Fees Master needs groups and types to choose from. Insert-only (CLAUDE.md
// §2): a group or type that exists, whatever its description, flag, code or
// status now, is never changed.
import type { Prisma } from "@/generated/prisma/client";

/** Fees Group 2.png's rows, in its order; ✓ = Online Admission Fees (BR-F6). */
export const BASE_FEES_GROUPS = [
  {
    name: "Admission Application Fee",
    description: "Standard online admission application processing fee",
    isOnlineAdmissionFee: true,
  },
  {
    name: "Admission Processing Fee",
    description: "Document verification and admission processing charge",
    isOnlineAdmissionFee: true,
  },
  {
    name: "Registration & Assessment Fee",
    description: "Applicant registration and placement assessment fee",
    isOnlineAdmissionFee: true,
  },
  {
    name: "Entrance Exam Fee",
    description: "Written and oral entrance examination fee",
    isOnlineAdmissionFee: true,
  },
  {
    name: "New Student Enrollment Fee",
    description: "Initial enrollment confirmation fee for admitted applicants",
    isOnlineAdmissionFee: true,
  },
  {
    name: "Monthly fees",
    description: "Monthly tuition fees",
    isOnlineAdmissionFee: false,
  },
  {
    name: "Exam fees",
    description: "Term examination fees",
    isOnlineAdmissionFee: false,
  },
] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const EXAM_FEES = [
  { name: "First term exam fee", code: "EXM-1" },
  { name: "Mid term exam fee", code: "EXM-2" },
  { name: "Final exam fee", code: "EXM-3" },
] as const;

export type BaseFeesType = {
  name: string;
  /** Already in upper case, as the form saves a code. */
  code: string;
  description: string;
};

/** The admission fee, a tuition fee for each month, then the three exam fees. */
export const BASE_FEES_TYPES: readonly BaseFeesType[] = [
  {
    name: "Admission fee",
    code: "ADM",
    description: "Fees paid with an online admission application.",
  },
  ...MONTHS.map((month) => ({
    name: `${month} tuition`,
    code: `TUI-${month.slice(0, 3).toUpperCase()}`,
    description: `Tuition fee for ${month}.`,
  })),
  ...EXAM_FEES.map((fee) => ({
    ...fee,
    description: `${fee.name}, payable before the exam starts.`,
  })),
];

/** The seed's client, or a transaction's (the integration test rolls back). */
export type FeesSeedClient = Pick<
  Prisma.TransactionClient,
  "feesGroup" | "feesType"
>;

export type FeesSeedResult = {
  groups: number;
  types: number;
  /** Types left out because another type already has their code. */
  skippedTypes: string[];
};

/** Inserts the missing groups and types; says how many went in. */
export async function seedFeesSetup(
  db: FeesSeedClient,
): Promise<FeesSeedResult> {
  const groupsBefore = await db.feesGroup.count();
  // update: {} leaves an existing group as it is; the unique index ignores
  // case, so an existing "monthly fees" counts as "Monthly fees".
  for (const group of BASE_FEES_GROUPS) {
    await db.feesGroup.upsert({
      where: { name: group.name },
      update: {},
      create: group,
    });
  }

  const typesBefore = await db.feesType.count();
  const skippedTypes: string[] = [];
  for (const type of BASE_FEES_TYPES) {
    // A new type whose code another type already has would break the code's
    // unique index: it is left out, and the admin's type keeps the code.
    const sameName = await db.feesType.findUnique({
      where: { name: type.name },
      select: { id: true },
    });
    if (sameName === null) {
      const sameCode = await db.feesType.findUnique({
        where: { code: type.code },
        select: { id: true },
      });
      if (sameCode !== null) {
        skippedTypes.push(type.name);
        continue;
      }
    }
    await db.feesType.upsert({
      where: { name: type.name },
      update: {},
      create: type,
    });
  }

  return {
    groups: (await db.feesGroup.count()) - groupsBefore,
    types: (await db.feesType.count()) - typesBefore,
    skippedTypes,
  };
}
