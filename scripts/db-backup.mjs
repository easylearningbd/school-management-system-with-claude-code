#!/usr/bin/env node
/**
 * Backs up the database named in DATABASE_URL with mysqldump (CLAUDE.md §2, §4).
 *
 *   npm run db:backup
 *
 * Writes backups/<db>_<yyyyMMdd_HHmm>.sql through --result-file (never through
 * a shell redirect, which PowerShell would save as UTF-16). The password is
 * passed to mysqldump in the MYSQL_PWD environment variable, never on the
 * command line, so it does not show up in process listings.
 *
 * MYSQLDUMP_PATH selects the binary (default "mysqldump"); on XAMPP it is
 * C:/xampp/mysql/bin/mysqldump.exe.
 *
 * Exits non-zero, and removes any partial file, if the dump fails: callers
 * must not continue with a schema change after a failed backup.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BACKUP_DIR = join(ROOT, "backups");

function fail(message) {
  console.error(`Backup failed: ${message}`);
  process.exit(1);
}

function loadEnv() {
  const envFile = join(ROOT, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

function parseDatabaseUrl(value) {
  if (!value) fail("DATABASE_URL is not set (see .env.example).");
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("DATABASE_URL is not a valid URL.");
  }
  if (!/^(mysql|mariadb):$/.test(url.protocol)) {
    fail(
      `DATABASE_URL must start with mysql:// or mariadb://, not ${url.protocol}//`,
    );
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database) fail("DATABASE_URL has no database name.");
  return {
    host: url.hostname || "localhost",
    port: url.port || "3306",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  };
}

/** backups/<db>_<yyyyMMdd_HHmm>.sql, or with seconds if that name is taken. */
function backupPath(database, now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  const safeName = database.replace(/[^A-Za-z0-9_-]/g, "_");
  const path = join(BACKUP_DIR, `${safeName}_${stamp}.sql`);
  return existsSync(path)
    ? join(BACKUP_DIR, `${safeName}_${stamp}${pad(now.getSeconds())}.sql`)
    : path;
}

function main() {
  loadEnv();
  const db = parseDatabaseUrl(process.env.DATABASE_URL);
  const mysqldump = process.env.MYSQLDUMP_PATH || "mysqldump";
  mkdirSync(BACKUP_DIR, { recursive: true });
  const file = backupPath(db.database);
  if (existsSync(file))
    fail(`${relative(ROOT, file)} already exists; not overwriting it.`);

  const args = [
    "--protocol=TCP",
    `--host=${db.host}`,
    `--port=${db.port}`,
    `--user=${db.user}`,
    "--single-transaction",
    "--routines",
    "--triggers",
    "--default-character-set=utf8mb4",
    `--result-file=${file}`,
    "--databases",
    db.database,
  ];
  const result = spawnSync(mysqldump, args, {
    env: { ...process.env, MYSQL_PWD: db.password },
    stdio: ["ignore", "inherit", "inherit"],
  });

  const removePartial = () => existsSync(file) && rmSync(file);
  if (result.error) {
    removePartial();
    fail(
      result.error.code === "ENOENT"
        ? `"${mysqldump}" was not found. Set MYSQLDUMP_PATH in .env (XAMPP: C:/xampp/mysql/bin/mysqldump.exe).`
        : result.error.message,
    );
  }
  if (result.status !== 0) {
    removePartial();
    fail(`mysqldump exited with code ${result.status}.`);
  }
  // mysqldump ends a complete dump with this comment; anything else is truncated.
  const tail = existsSync(file) ? readFileSync(file, "utf8").slice(-200) : "";
  if (!tail.includes("-- Dump completed")) {
    removePartial();
    fail("the dump file is missing or incomplete.");
  }

  const kb = (statSync(file).size / 1024).toFixed(1);
  console.log(
    `Backed up "${db.database}" to ${relative(ROOT, file)} (${kb} KB).`,
  );
}

main();
