import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

// No "server-only" import here or in auth.ts: the Better Auth CLI and the
// seed script load these files outside Next.js, where that import throws.

// Next.js reloads modules on every change in development; keeping the client
// on globalThis stops each reload from opening another connection pool.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example).");
  // The adapter accepts mysql:// URLs and rewrites them for the driver.
  return new PrismaClient({ adapter: new PrismaMariaDb(url) });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
