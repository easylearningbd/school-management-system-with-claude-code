// Seed: the first admin and teacher accounts (PRD §2.1). Run: npm run db:seed
// Safe to rerun (CLAUDE.md §2): an email that already exists is skipped. Its
// row is never updated and its password is never reset.
import { existsSync } from "node:fs";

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

// Expected problems (bad config) are reported without a stack trace.
class SeedError extends Error {}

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
