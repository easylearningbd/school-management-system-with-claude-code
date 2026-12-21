// The records fees-collect.spec.ts makes for its run (E2E_RUN_ID), named in
// one place so fee-reports.spec.ts, which runs after it, finds the same
// ones and signs in as the same ZZ teacher and students. Their passwords
// come from E2E_FC_PASSWORD, set once per run by playwright.config.ts, so
// every worker of the run knows them. The run leaves:
//  - a class "ZZ Test FC<run> Class 1" with section "… ZZ A" in a Class
//    Setup, a department, a designation, the ZZ teacher, a guardian;
//  - ZZ Student 1, 2 and 3 with logins in the working session;
//  - the fees group "ZZ FC<run> Fees Group" with ZZ Fee 1 (100.00 due the
//    run's tomorrow, fixed 5.00), ZZ Fee 2 (45.00 due the run's yesterday,
//    2.5 %) and ZZ Fee 3 (60.00 due the run's yesterday, fixed 5.00),
//    assigned to students 1 and 2 (student 3 has no fees);
//  - payments made on the run's day: student 1's Fee 1 (cash, 100.00),
//    Fee 2 (cash, 46.13, reverted) and Fee 3 (cash, 65.00), and student
//    2's Fee 1 (online, 100.00, TX-<RUN>-9921). Student 1's Fee 2 and
//    student 2's Fee 2 and Fee 3 stay unpaid.
import { createHash } from "node:crypto";
import type { Account } from "./support";

export const RUN = process.env.E2E_RUN_ID ?? "";
export const RUN_UPPER = RUN.toUpperCase();
const prefix = `ZZ Test FC${RUN}`;
const named = (suffix: string) => `${prefix} ${suffix}`;
export const DEPT = named("Dept");
export const DESIG = named("Desig");
export const CLASS = named("Class 1");
export const SEC_A = named("ZZ A");
export const CLASS_SECTION = `${CLASS} (${SEC_A})`;

// Not "ZZ Fees Group…": fees-assign.spec.ts cleans up every group so named.
export const GROUP = `ZZ FC${RUN} Fees Group`;
export const FEE_1 = `ZZ Fee 1 FC${RUN}`;
export const FEE_2 = `ZZ Fee 2 FC${RUN}`;
export const FEE_3 = `ZZ Fee 3 FC${RUN}`;
/** Student 2's online payment of ZZ Fee 1. */
export const ONLINE_REFERENCE = `TX-${RUN_UPPER}-9921`;

const RUN_DIGITS = String(
  parseInt(
    createHash("sha256")
      .update(`${RUN}|fees-collect`)
      .digest("hex")
      .slice(0, 8),
    16,
  ) % 1_000_000,
).padStart(6, "0");

function password(n: number): string {
  const base = process.env.E2E_FC_PASSWORD;
  if (!base) {
    throw new Error(
      "E2E_FC_PASSWORD is not set; run through playwright.config.ts",
    );
  }
  return `${base}${n}`;
}

export const TEACHER = {
  code: `ZZFC-001-${RUN_UPPER}`,
  lastName: `FC${RUN} T1`,
  name: named("T1"),
  email: `zz.fc.${RUN}.t1@school.test`,
  phone: `017 ${RUN_DIGITS} 06`,
  password: password(1),
};
export const TEACHER_ACCOUNT: Account = {
  role: "teacher",
  name: TEACHER.name,
  email: TEACHER.email,
  password: TEACHER.password,
};
export const GUARDIAN = {
  name: named("Guardian"),
  phone: `019 ${RUN_DIGITS} 06`,
};
export const ADMISSION = `ZZFC-${RUN_UPPER}`;

export type Kid = {
  admissionNo: string;
  rollNo: string;
  lastName: string;
  email: string;
  password: string;
};
const kid = (n: number): Kid => ({
  admissionNo: `${ADMISSION}-00${n}`,
  rollNo: String(n),
  lastName: `${n} FC${RUN}`,
  email: `zz.fc.${RUN}.s${n}@school.test`,
  password: password(10 + n),
});
export const S1 = kid(1);
export const S2 = kid(2);
export const S3 = kid(3);
export const nameOf = (s: Kid) => `ZZ Student ${s.lastName}`;

export const studentAccount = (s: Kid): Account => ({
  role: "student",
  name: nameOf(s),
  email: s.email,
  password: s.password,
});
