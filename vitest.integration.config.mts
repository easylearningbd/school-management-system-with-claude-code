// Integration tests: the real Prisma client against the TEST database only
// (CLAUDE.md §2: tests never use the dev database). Each test works inside
// a transaction it always rolls back, so the test database keeps its data.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

const TEST_DATABASE = "school_test";

const env = parseEnv(readFileSync(".env.test", "utf8"));
const databaseName = new URL(
  env.DATABASE_URL ?? "mysql://missing/",
).pathname.slice(1);
if (databaseName !== TEST_DATABASE) {
  throw new Error(
    `Integration tests run only against the ${TEST_DATABASE} database; .env.test names "${databaseName}".`,
  );
}

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    env: { DATABASE_URL: env.DATABASE_URL ?? "" },
    // One connection pool, one test at a time: they share the database.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
