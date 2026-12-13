import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";

export type Profile = {
  name: string;
  email: string;
  phone: string | null;
  dateOfBirth: Date | null;
};

/**
 * The signed-in user's own profile. Callers pass the id from the session; the
 * session was just read for that user, and deleting a user deletes its
 * sessions, so the row exists.
 */
export const getProfile = cache(async (userId: string): Promise<Profile> =>
  prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true, phone: true, dateOfBirth: true },
  }),
);
