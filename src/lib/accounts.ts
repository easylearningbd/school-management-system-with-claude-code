// Login accounts the admin makes (BR-P5): Student Create and Create Staff.
// The user row and its credential account are written inside the caller's
// transaction, with the record they belong to; the password is hashed
// before it starts, with Better Auth's own hasher and id format, as
// sign-up and prisma/seed.ts do. Callers check the role first.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";

/** A new user id and its hashed credential, ready for createLoginUser. */
export type PreparedLogin = {
  userId: string;
  credential: {
    id: string;
    providerId: "credential";
    accountId: string;
    password: string;
  };
};

/**
 * The ids and the password hash of a new login. Hashing is slow, so it
 * runs before the transaction. The password itself is never stored or
 * logged.
 */
export async function prepareLogin(password: string): Promise<PreparedLogin> {
  const ctx = await auth.$context;
  const userId = ctx.generateId({ model: "user" });
  const accountId = ctx.generateId({ model: "account" });
  if (!userId || !accountId) {
    throw new Error("Better Auth must generate ids in the app");
  }
  return {
    userId,
    credential: {
      id: accountId,
      providerId: "credential",
      // Better Auth uses the user id as the credential account id.
      accountId: userId,
      password: await ctx.password.hash(password),
    },
  };
}

/** What a new login user is, besides its id: set by the server only. */
export type LoginUser = Pick<
  Prisma.UserUncheckedCreateInput,
  "name" | "email" | "role" | "username" | "displayUsername" | "phone"
> & { dateOfBirth?: Date | null };

/** Creates the user and its credential account in the caller's transaction. */
export async function createLoginUser(
  tx: Prisma.TransactionClient,
  login: PreparedLogin,
  user: LoginUser,
): Promise<void> {
  await tx.user.create({
    data: {
      ...user,
      id: login.userId,
      emailVerified: false,
      accounts: { create: login.credential },
    },
    select: { id: true },
  });
}
