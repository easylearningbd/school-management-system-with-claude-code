// Read-only checks against the TEST database (CLAUDE.md §2). Only SELECTs.
import * as mariadb from "mariadb";

const TEST_DATABASE = "school_test";

async function withTestDatabase<T>(
  work: (connection: mariadb.Connection) => Promise<T>,
): Promise<T> {
  const url = new URL(process.env.DATABASE_URL ?? "mysql://missing/");
  if (url.pathname !== `/${TEST_DATABASE}`) {
    throw new Error(`e2e checks read only the ${TEST_DATABASE} database`);
  }
  const connection = await mariadb.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: TEST_DATABASE,
  });
  try {
    return await work(connection);
  } finally {
    await connection.end();
  }
}

/**
 * How many session rows were started from `ip`. Each test signs in from its
 * own address (see ipFor), so this counts that test's sessions only.
 */
export function sessionsFromIp(ip: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM session WHERE ip_address = ?",
      [ip],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type ProfileRow = {
  name: string;
  email: string;
  phone: string | null;
  /** "1990-05-17", or null. */
  dateOfBirth: string | null;
};

/** The profile columns of the account with `email`, as stored. */
export function profileRow(email: string): Promise<ProfileRow> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<ProfileRow[]>(
      `SELECT name, email, phone,
              DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS dateOfBirth
         FROM user WHERE email = ?`,
      [email],
    );
    const row = rows[0];
    if (!row) throw new Error(`no user ${email} in ${TEST_DATABASE}`);
    return { ...row };
  });
}

/** The name + status tables the setup pages edit. */
const NAME_STATUS_TABLES = ["class", "section", "shift"] as const;
export type NameStatusTableName = (typeof NAME_STATUS_TABLES)[number];

export type NameStatusRecord = { id: number; name: string; status: string };

// A table name can't be a query parameter, so only these three are allowed.
function tableName(table: NameStatusTableName): string {
  if (!NAME_STATUS_TABLES.includes(table)) {
    throw new Error(`unknown table ${table}`);
  }
  return `\`${table}\``;
}

/** The rows of `table` whose name starts with `prefix`, oldest first. */
export function recordsNamed(
  table: NameStatusTableName,
  prefix: string,
): Promise<NameStatusRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<NameStatusRecord[]>(
      `SELECT id, name, status FROM ${tableName(table)} WHERE name LIKE ? ORDER BY id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** How many rows `table` has. */
export function recordCount(table: NameStatusTableName): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM ${tableName(table)}`,
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** How many sessions the account with `email` has. */
export function sessionsOfUser(email: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM session s
         JOIN user u ON u.id = s.user_id
        WHERE u.email = ?`,
      [email],
    );
    return Number(rows[0]?.n ?? 0);
  });
}
