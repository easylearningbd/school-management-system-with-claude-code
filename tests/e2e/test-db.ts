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
const NAME_STATUS_TABLES = [
  "class",
  "section",
  "shift",
  "student_category",
] as const;
export type NameStatusTableName = (typeof NAME_STATUS_TABLES)[number];

export type NameStatusRecord = { id: number; name: string; status: string };

// A table name can't be a query parameter, so only these are allowed.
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

export type ClassSetupRecord = {
  id: number;
  status: string;
  /** The linked sections' names, sorted. */
  sections: string[];
};

/** The setup of the class named `className`, with its sections, or null. */
export function classSetupOf(
  className: string,
): Promise<ClassSetupRecord | null> {
  return withTestDatabase(async (connection) => {
    const setups = await connection.query<{ id: number; status: string }[]>(
      `SELECT cs.id, cs.status FROM class_setup cs
         JOIN class c ON c.id = cs.class_id
        WHERE c.name = ?`,
      [className],
    );
    const setup = setups[0];
    if (!setup) return null;
    const sections = await connection.query<{ name: string }[]>(
      `SELECT s.name FROM class_setup_section l
         JOIN section s ON s.id = l.section_id
        WHERE l.class_setup_id = ?
        ORDER BY s.name`,
      [setup.id],
    );
    return {
      id: setup.id,
      status: setup.status,
      sections: sections.map((row) => row.name),
    };
  });
}

/** How many section links the setup `setupId` has (0 once it is deleted). */
export function classSetupLinkCount(setupId: number): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM class_setup_section WHERE class_setup_id = ?",
      [setupId],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** How many class setups there are. */
export function classSetupCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM class_setup",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type SubjectRecord = {
  id: number;
  name: string;
  code: string;
  category: string;
  type: string;
  status: string;
};

/** The subjects whose code starts with `prefix`, oldest first. */
export function subjectsCoded(prefix: string): Promise<SubjectRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<SubjectRecord[]>(
      `SELECT id, name, code, category, type, status FROM subject
        WHERE code LIKE ? ORDER BY id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** How many subjects there are. */
export function subjectCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM subject",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type ClassRoomRecord = {
  id: number;
  roomNo: string;
  capacity: number;
  status: string;
};

/** The class rooms whose Room No starts with `prefix`, oldest first. */
export function classRoomsNamed(prefix: string): Promise<ClassRoomRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<ClassRoomRecord[]>(
      `SELECT id, room_no AS roomNo, capacity, status FROM class_room
        WHERE room_no LIKE ? ORDER BY id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** How many class rooms there are. */
export function classRoomCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM class_room",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** The id of the academic session called `name` ("2025"); fails if none. */
export function academicSessionId(name: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ id: number }[]>(
      "SELECT id FROM academic_session WHERE name = ?",
      [name],
    );
    const row = rows[0];
    if (!row)
      throw new Error(`no academic session ${name} in ${TEST_DATABASE}`);
    return row.id;
  });
}

export type SubjectAssignDbRecord = {
  id: number;
  session: string;
  className: string;
  sectionName: string;
  status: string;
  /** Its rows, oldest first. */
  items: { id: number; subjectCode: string; teacherEmail: string }[];
};

/** The subject assigns of the classes whose name starts with `prefix`. */
export function subjectAssignsOf(
  prefix: string,
): Promise<SubjectAssignDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const assigns = await connection.query<
      Omit<SubjectAssignDbRecord, "items">[]
    >(
      `SELECT a.id, s.name AS session, c.name AS className,
              x.name AS sectionName, a.status
         FROM subject_assign a
         JOIN academic_session s ON s.id = a.session_id
         JOIN class c ON c.id = a.class_id
         JOIN section x ON x.id = a.section_id
        WHERE c.name LIKE ? ORDER BY a.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    const result: SubjectAssignDbRecord[] = [];
    for (const assign of assigns) {
      const items = await connection.query<SubjectAssignDbRecord["items"]>(
        `SELECT i.id, j.code AS subjectCode, u.email AS teacherEmail
           FROM subject_assign_item i
           JOIN subject j ON j.id = i.subject_id
           JOIN user u ON u.id = i.teacher_id
          WHERE i.subject_assign_id = ? ORDER BY i.id`,
        [assign.id],
      );
      result.push({ ...assign, items: items.map((item) => ({ ...item })) });
    }
    return result;
  });
}

/** How many rows the subject assign `id` has (0 once it is deleted). */
export function subjectAssignItemCount(id: number): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM subject_assign_item WHERE subject_assign_id = ?",
      [id],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** How many subject assigns the session called `session` has. */
export function subjectAssignCount(session: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM subject_assign a
         JOIN academic_session s ON s.id = a.session_id
        WHERE s.name = ?`,
      [session],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type TimeSlotRecord = {
  id: number;
  type: "CLASS" | "EXAM";
  /** "HH:MM", as stored. */
  startTime: string;
  endTime: string;
  status: string;
};

/** Every time slot, by id. */
export function timeSlots(): Promise<TimeSlotRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<TimeSlotRecord[]>(
      `SELECT id, type, start_time AS startTime, end_time AS endTime, status
         FROM time_schedule ORDER BY id`,
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type GuardianDbRecord = {
  id: number;
  name: string;
  phone: string;
  phoneDigits: string;
  email: string | null;
  profession: string | null;
  relation: string | null;
  address: string | null;
  position: string | null;
  placeOfWork: string | null;
  fatherName: string | null;
  fatherPhone: string | null;
  fatherProfession: string | null;
  fatherNationality: string | null;
  fatherIdNumber: string | null;
  motherName: string | null;
  motherPhone: string | null;
  motherProfession: string | null;
  motherIdNumber: string | null;
  status: string;
  imageFileId: number | null;
  fatherImageFileId: number | null;
  motherImageFileId: number | null;
};

/** The guardians whose name starts with `prefix`, oldest first. */
export function guardiansNamed(prefix: string): Promise<GuardianDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<GuardianDbRecord[]>(
      `SELECT id, name, phone, phone_digits AS phoneDigits, email, profession,
              relation, address, position, place_of_work AS placeOfWork,
              father_name AS fatherName, father_phone AS fatherPhone,
              father_profession AS fatherProfession,
              father_nationality AS fatherNationality,
              father_id_number AS fatherIdNumber, mother_name AS motherName,
              mother_phone AS motherPhone,
              mother_profession AS motherProfession,
              mother_id_number AS motherIdNumber, status,
              image_file_id AS imageFileId,
              father_image_file_id AS fatherImageFileId,
              mother_image_file_id AS motherImageFileId
         FROM guardian WHERE name LIKE ? ORDER BY id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** How many guardians there are. */
export function guardianCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      "SELECT COUNT(*) AS n FROM guardian",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type FileDbRecord = {
  id: number;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

/** The file rows with these ids that exist, by id. */
export function fileRows(ids: readonly number[]): Promise<FileDbRecord[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<FileDbRecord[]>(
      `SELECT id, storage_key AS storageKey, original_name AS originalName,
              mime_type AS mimeType, size_bytes AS sizeBytes
         FROM file WHERE id IN (?) ORDER BY id`,
      [ids],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** Every stored file's key, as the file table lists them. */
export function allStorageKeys(): Promise<string[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ storageKey: string }[]>(
      "SELECT storage_key AS storageKey FROM file ORDER BY storage_key",
    );
    return rows.map((row) => row.storageKey);
  });
}
