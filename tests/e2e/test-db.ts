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
  "department",
  "designation",
  "exam_type",
  "question_group",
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

export type DepartmentDbRecord = {
  id: number;
  name: string;
  status: string;
  /** The manager's login email, or null for none. */
  managerEmail: string | null;
};

/** The departments whose name starts with `prefix`, oldest first. */
export function departmentsNamed(
  prefix: string,
): Promise<DepartmentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<DepartmentDbRecord[]>(
      `SELECT d.id, d.name, d.status, u.email AS managerEmail
         FROM department d LEFT JOIN user u ON u.id = d.manager_user_id
        WHERE d.name LIKE ? ORDER BY d.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type StudentDbRecord = {
  id: number;
  admissionNo: string;
  firstName: string;
  lastName: string;
  email: string | null;
  mobile: string | null;
  status: string;
  userId: string;
  imageFileId: number | null;
  previousSchoolFileId: number | null;
  previousSchoolInfo: string | null;
  attendedPreviously: number;
  mustChangePassword: number;
  /** The student's department, or null for none. */
  departmentName: string | null;
  /** The login account's columns. */
  username: string | null;
  loginEmail: string;
  userName: string;
  role: string;
};

/** The students whose Admission No starts with `prefix`, oldest first. */
export function studentsAdmitted(prefix: string): Promise<StudentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<StudentDbRecord[]>(
      `SELECT s.id, s.admission_no AS admissionNo, s.first_name AS firstName,
              s.last_name AS lastName, s.email, s.mobile, s.status,
              s.user_id AS userId, s.image_file_id AS imageFileId,
              s.previous_school_file_id AS previousSchoolFileId,
              s.previous_school_info AS previousSchoolInfo,
              s.attended_previously AS attendedPreviously,
              s.must_change_password AS mustChangePassword,
              d.name AS departmentName,
              u.username, u.email AS loginEmail, u.name AS userName, u.role
         FROM student s JOIN user u ON u.id = s.user_id
         LEFT JOIN department d ON d.id = s.department_id
        WHERE s.admission_no LIKE ? ORDER BY s.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type StudentDocumentDbRecord = {
  id: number;
  name: string;
  fileId: number;
};

/** A student's documents, oldest first. */
export function studentDocuments(
  studentId: number,
): Promise<StudentDocumentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<StudentDocumentDbRecord[]>(
      `SELECT id, name, file_id AS fileId FROM student_document
        WHERE student_id = ? ORDER BY id`,
      [studentId],
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type EnrollmentDbRecord = {
  session: string;
  className: string;
  sectionName: string;
  shiftName: string | null;
  rollNo: number;
};

/** A student's enrollments, by session. */
export function enrollmentsOf(
  studentId: number,
): Promise<EnrollmentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<EnrollmentDbRecord[]>(
      `SELECT a.name AS session, c.name AS className, x.name AS sectionName,
              h.name AS shiftName, e.roll_no AS rollNo
         FROM student_enrollment e
         JOIN academic_session a ON a.id = e.session_id
         JOIN class c ON c.id = e.class_id
         JOIN section x ON x.id = e.section_id
         LEFT JOIN shift h ON h.id = e.shift_id
        WHERE e.student_id = ? ORDER BY a.name`,
      [studentId],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** How many rows of `user`, `account` and `session` belong to `userId`. */
export function loginRowsOf(
  userId: string,
): Promise<{ users: number; accounts: number; sessions: number }> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      { users: bigint; accounts: bigint; sessions: bigint }[]
    >(
      `SELECT (SELECT COUNT(*) FROM user WHERE id = ?) AS users,
              (SELECT COUNT(*) FROM account WHERE user_id = ?) AS accounts,
              (SELECT COUNT(*) FROM session WHERE user_id = ?) AS sessions`,
      [userId, userId, userId],
    );
    const row = rows[0];
    return {
      users: Number(row?.users ?? 0),
      accounts: Number(row?.accounts ?? 0),
      sessions: Number(row?.sessions ?? 0),
    };
  });
}

export type StaffDbRecord = {
  id: number;
  userId: string;
  staffCode: string;
  firstName: string;
  lastName: string | null;
  fatherName: string | null;
  motherName: string | null;
  gender: string;
  /** yyyy-MM-dd. */
  dateOfBirth: string;
  joiningDate: string | null;
  maritalStatus: string | null;
  phone: string;
  phoneDigits: string;
  emergencyContact: string | null;
  /** As stored: "12500.50". */
  basicSalary: string;
  currentAddress: string | null;
  permanentAddress: string | null;
  imageFileId: number | null;
  mustChangePassword: number;
  status: string;
  departmentName: string;
  designationName: string;
  /** The login: user.email, user.role, user.name, user.phone. */
  email: string;
  role: string;
  userName: string;
  userPhone: string | null;
  userDateOfBirth: string | null;
};

/** The staff rows whose Staff Id starts with `prefix`, oldest first. */
export function staffCoded(prefix: string): Promise<StaffDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<StaffDbRecord[]>(
      `SELECT s.id, s.user_id AS userId, s.staff_code AS staffCode,
              s.first_name AS firstName, s.last_name AS lastName,
              s.father_name AS fatherName, s.mother_name AS motherName,
              s.gender, DATE_FORMAT(s.date_of_birth, '%Y-%m-%d') AS dateOfBirth,
              DATE_FORMAT(s.joining_date, '%Y-%m-%d') AS joiningDate,
              s.marital_status AS maritalStatus, s.phone,
              s.phone_digits AS phoneDigits,
              s.emergency_contact AS emergencyContact,
              CAST(s.basic_salary AS CHAR) AS basicSalary,
              s.current_address AS currentAddress,
              s.permanent_address AS permanentAddress,
              s.image_file_id AS imageFileId,
              s.must_change_password AS mustChangePassword, s.status,
              dep.name AS departmentName, des.name AS designationName,
              u.email, u.role, u.name AS userName, u.phone AS userPhone,
              DATE_FORMAT(u.date_of_birth, '%Y-%m-%d') AS userDateOfBirth
         FROM staff s
         JOIN user u ON u.id = s.user_id
         JOIN department dep ON dep.id = s.department_id
         JOIN designation des ON des.id = s.designation_id
        WHERE s.staff_code LIKE ? ORDER BY s.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type StaffDocumentDbRecord = {
  id: number;
  name: string;
  fileId: number;
};

export function staffDocuments(
  staffId: number,
): Promise<StaffDocumentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<StaffDocumentDbRecord[]>(
      `SELECT id, name, file_id AS fileId FROM staff_document
        WHERE staff_id = ? ORDER BY id`,
      [staffId],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** A user's id and role by login email, or null when there is none. */
export function userByEmail(
  email: string,
): Promise<{ id: string; role: string } | null> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ id: string; role: string }[]>(
      "SELECT id, role FROM user WHERE email = ?",
      [email],
    );
    const row = rows[0];
    return row ? { id: row.id, role: row.role } : null;
  });
}

/** How many teacher accounts have no staff row (made by the seed). */
export function teachersWithoutStaff(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM user u
        WHERE u.role = 'teacher'
          AND NOT EXISTS (SELECT 1 FROM staff s WHERE s.user_id = u.id)`,
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** Every class room, active or not, by id. */
export function allClassRooms(): Promise<ClassRoomRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<ClassRoomRecord[]>(
      "SELECT id, room_no AS roomNo, capacity, status FROM class_room ORDER BY id",
    );
    return rows.map((row) => ({ ...row }));
  });
}

export type RoutinePeriodDbRecord = {
  id: number;
  className: string;
  sectionName: string;
  /** null: no shift. */
  shiftName: string | null;
  day: string;
  timeScheduleId: number;
  subjectCode: string;
  teacherEmail: string;
  roomNo: string;
};

/**
 * The class routine's periods of the classes whose name starts with
 * `prefix`, in any session, by day, then time slot.
 */
export function routinePeriodsOf(
  prefix: string,
): Promise<RoutinePeriodDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<RoutinePeriodDbRecord[]>(
      `SELECT r.id, c.name AS className, s.name AS sectionName,
              sh.name AS shiftName, r.day, r.time_schedule_id AS timeScheduleId,
              sub.code AS subjectCode, u.email AS teacherEmail,
              room.room_no AS roomNo
         FROM class_routine r
         JOIN \`class\` c ON c.id = r.class_id
         JOIN section s ON s.id = r.section_id
         LEFT JOIN shift sh ON sh.id = r.shift_id
         JOIN subject sub ON sub.id = r.subject_id
         JOIN user u ON u.id = r.teacher_id
         JOIN class_room room ON room.id = r.class_room_id
        WHERE c.name LIKE ?
        ORDER BY r.day, r.time_schedule_id, s.name`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** The Room No of each period at `day` ("SUN") and slot, in the current session. */
export function roomsBusyAt(
  day: string,
  timeScheduleId: number,
): Promise<string[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ roomNo: string }[]>(
      `SELECT room.room_no AS roomNo
         FROM class_routine r
         JOIN class_room room ON room.id = r.class_room_id
         JOIN academic_session a ON a.id = r.session_id
        WHERE a.is_current = 1 AND r.day = ? AND r.time_schedule_id = ?`,
      [day, timeScheduleId],
    );
    return rows.map((row) => row.roomNo);
  });
}

export type MarksGradeDbRecord = {
  id: number;
  name: string;
  /** "5.00", as the DECIMAL(3,2) column holds it. */
  point: string;
  percentFrom: number;
  percentUpto: number;
  remarks: string | null;
  status: string;
};

/** Every marks grade, highest band first, as stored. */
export function allMarksGrades(): Promise<MarksGradeDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<MarksGradeDbRecord[]>(
      `SELECT id, name, CAST(point AS CHAR) AS point,
              percent_from AS percentFrom, percent_upto AS percentUpto,
              remarks, status
         FROM marks_grade
        ORDER BY percent_from DESC, id`,
    );
    return rows.map((row) => ({ ...row }));
  });
}

/** The value of the setting row `key`, or null when there is none. */
export function settingValue(key: string): Promise<string | null> {
  return withTestDatabase(async (connection) => {
    // `key` is a MySQL keyword: quoted.
    const rows = await connection.query<{ value: string }[]>(
      "SELECT value FROM setting WHERE `key` = ?",
      [key],
    );
    return rows[0]?.value ?? null;
  });
}

export type ExamPaperDbRecord = {
  routineId: number;
  className: string;
  sectionName: string;
  examTypeName: string;
  /** "2026-11-22": the routine's date. */
  examDate: string;
  /** The paper's own copy of the date (it must match the routine's). */
  paperDate: string;
  /** The paper's copies of the routine's class, section and exam type match. */
  copiesMatch: boolean;
  timeScheduleId: number;
  subjectCode: string;
  roomNo: string;
};

/**
 * The exam papers of the classes whose name starts with `prefix`, in any
 * session, by date, then time slot.
 */
export function examPapersOf(prefix: string): Promise<ExamPaperDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<ExamPaperDbRecord, "copiesMatch"> & { copiesMatch: number })[]
    >(
      `SELECT r.id AS routineId, c.name AS className, s.name AS sectionName,
              t.name AS examTypeName,
              DATE_FORMAT(r.exam_date, '%Y-%m-%d') AS examDate,
              DATE_FORMAT(p.exam_date, '%Y-%m-%d') AS paperDate,
              (p.session_id = r.session_id AND p.class_id = r.class_id
                AND p.section_id = r.section_id
                AND p.exam_type_id = r.exam_type_id) AS copiesMatch,
              p.time_schedule_id AS timeScheduleId,
              sub.code AS subjectCode, room.room_no AS roomNo
         FROM exam_routine_paper p
         JOIN exam_routine r ON r.id = p.exam_routine_id
         JOIN \`class\` c ON c.id = r.class_id
         JOIN section s ON s.id = r.section_id
         JOIN exam_type t ON t.id = r.exam_type_id
         JOIN subject sub ON sub.id = p.subject_id
         JOIN class_room room ON room.id = p.class_room_id
        WHERE c.name LIKE ?
        ORDER BY r.exam_date, p.time_schedule_id, s.name`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({
      ...row,
      copiesMatch: Number(row.copiesMatch) === 1,
    }));
  });
}

/** The exam routines (dates) of the classes whose name starts with `prefix`. */
export function examRoutineCount(prefix: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: number | bigint }[]>(
      `SELECT COUNT(*) AS n FROM exam_routine r
         JOIN \`class\` c ON c.id = r.class_id
        WHERE c.name LIKE ?`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** Every exam routine (date), of any class or session. */
export function allExamRoutineCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: number | bigint }[]>(
      "SELECT COUNT(*) AS n FROM exam_routine",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type ExamAssignDbRecord = {
  id: number;
  session: string;
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
  /** "100.00": the DECIMAL(6,2) column as text. */
  totalMark: string;
  /** Its mark rows in their order: "Written 70.00". */
  parts: string[];
};

/**
 * The exam assigns of the classes whose name starts with `prefix`, in any
 * session, oldest first.
 */
export function examAssignsOf(prefix: string): Promise<ExamAssignDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const assigns = await connection.query<Omit<ExamAssignDbRecord, "parts">[]>(
      `SELECT a.id, s.name AS session, t.name AS examTypeName,
              c.name AS className, x.name AS sectionName,
              j.name AS subjectName, CAST(a.total_mark AS CHAR) AS totalMark
         FROM exam_assign a
         JOIN academic_session s ON s.id = a.session_id
         JOIN exam_type t ON t.id = a.exam_type_id
         JOIN class c ON c.id = a.class_id
         JOIN section x ON x.id = a.section_id
         JOIN subject j ON j.id = a.subject_id
        WHERE c.name LIKE ? ORDER BY a.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    const result: ExamAssignDbRecord[] = [];
    for (const assign of assigns) {
      const parts = await connection.query<{ part: string }[]>(
        `SELECT CONCAT(title, ' ', CAST(mark AS CHAR)) AS part
           FROM exam_assign_part
          WHERE exam_assign_id = ? ORDER BY sort_order, id`,
        [assign.id],
      );
      result.push({ ...assign, parts: parts.map((row) => row.part) });
    }
    return result;
  });
}

/** Every exam assign, of any class or session. */
export function allExamAssignCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: number | bigint }[]>(
      "SELECT COUNT(*) AS n FROM exam_assign",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** Every exam assign part, of any assign: none is left without its assign. */
export function allExamAssignPartCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: number | bigint }[]>(
      "SELECT COUNT(*) AS n FROM exam_assign_part",
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type MarksRegisterDbRecord = {
  id: number;
  session: string;
  examTypeName: string;
  sectionName: string;
  subjectName: string;
  /**
   * Each entry as "<admission no> Absent 0.00" or "<admission no> 85.00
   * (Written 60.00, MCQ 25.00)", by admission no.
   */
  entries: string[];
};

/**
 * The marks registers (A-24) of the classes whose name starts with
 * `prefix`, in any session, oldest first, with their entries.
 */
export function marksRegistersOf(
  prefix: string,
): Promise<MarksRegisterDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const registers = await connection.query<
      Omit<MarksRegisterDbRecord, "entries">[]
    >(
      `SELECT r.id, s.name AS session, t.name AS examTypeName,
              x.name AS sectionName, j.name AS subjectName
         FROM marks_register r
         JOIN exam_assign a ON a.id = r.exam_assign_id
         JOIN academic_session s ON s.id = r.session_id
         JOIN exam_type t ON t.id = a.exam_type_id
         JOIN class c ON c.id = a.class_id
         JOIN section x ON x.id = a.section_id
         JOIN subject j ON j.id = a.subject_id
        WHERE c.name LIKE ? ORDER BY r.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    const result: MarksRegisterDbRecord[] = [];
    for (const register of registers) {
      const entries = await connection.query<
        {
          id: number;
          admissionNo: string;
          isAbsent: number;
          obtainedTotal: string;
        }[]
      >(
        `SELECT e.id, st.admission_no AS admissionNo, e.is_absent AS isAbsent,
                CAST(e.obtained_total AS CHAR) AS obtainedTotal
           FROM marks_register_entry e
           JOIN student st ON st.id = e.student_id
          WHERE e.marks_register_id = ? ORDER BY st.admission_no`,
        [register.id],
      );
      const lines: string[] = [];
      for (const entry of entries) {
        const parts = await connection.query<{ part: string }[]>(
          `SELECT CONCAT(p.title, ' ', CAST(ep.mark AS CHAR)) AS part
             FROM marks_register_entry_part ep
             JOIN exam_assign_part p ON p.id = ep.exam_assign_part_id
            WHERE ep.entry_id = ? ORDER BY p.sort_order, p.id`,
          [entry.id],
        );
        lines.push(
          entry.isAbsent
            ? `${entry.admissionNo} Absent ${entry.obtainedTotal}`
            : `${entry.admissionNo} ${entry.obtainedTotal} (${parts
                .map((row) => row.part)
                .join(", ")})`,
        );
      }
      result.push({ ...register, entries: lines });
    }
    return result;
  });
}

/** Every marks register entry, of any register: none is left without one. */
export function allMarksEntryCount(): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: number | bigint }[]>(
      `SELECT (SELECT COUNT(*) FROM marks_register_entry)
            + (SELECT COUNT(*) FROM marks_register_entry_part) AS n`,
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type QuestionDbRecord = {
  id: number;
  groupName: string;
  type: string;
  questionText: string;
  /** As stored: "2.00". */
  mark: string;
  status: string;
  /** "text" or "text ✓" (the correct ones), in order. */
  options: string[];
};

/** The questions whose text starts with `prefix`, oldest first, with options. */
export function questionsOf(prefix: string): Promise<QuestionDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const questions = await connection.query<
      Omit<QuestionDbRecord, "options">[]
    >(
      `SELECT q.id, g.name AS groupName, q.type, q.question_text AS questionText,
              CAST(q.mark AS CHAR) AS mark, q.status
         FROM question q JOIN question_group g ON g.id = q.question_group_id
        WHERE q.question_text LIKE ? ORDER BY q.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    const result: QuestionDbRecord[] = [];
    for (const question of questions) {
      const options = await connection.query<
        { optionText: string; isCorrect: number }[]
      >(
        `SELECT option_text AS optionText, is_correct AS isCorrect
           FROM question_option WHERE question_id = ? ORDER BY sort_order`,
        [question.id],
      );
      result.push({
        ...question,
        options: options.map((o) =>
          o.isCorrect ? `${o.optionText} ✓` : o.optionText,
        ),
      });
    }
    return result;
  });
}

export type HomeworkDbRecord = {
  id: number;
  className: string;
  sectionName: string;
  subjectName: string;
  type: string;
  /** As stored: "100.00". */
  marks: string;
  /** "2026-12-08". */
  date: string;
  submissionDate: string;
  description: string | null;
  documentFileId: number | null;
  status: string;
  /** In their saved order. */
  questionIds: number[];
};

/** The homework of the classes whose name starts with `prefix`, oldest first. */
export function homeworkOf(prefix: string): Promise<HomeworkDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<HomeworkDbRecord, "questionIds"> & { questionIds: string | null })[]
    >(
      `SELECT h.id, c.name AS className, s.name AS sectionName,
              sub.name AS subjectName, h.type, CAST(h.marks AS CHAR) AS marks,
              DATE_FORMAT(h.date, '%Y-%m-%d') AS date,
              DATE_FORMAT(h.submission_date, '%Y-%m-%d') AS submissionDate,
              h.description, h.document_file_id AS documentFileId, h.status,
              (SELECT GROUP_CONCAT(hq.question_id ORDER BY hq.sort_order)
                 FROM homework_question hq WHERE hq.homework_id = h.id) AS questionIds
         FROM homework h
         JOIN class c ON c.id = h.class_id
         JOIN section s ON s.id = h.section_id
         JOIN subject sub ON sub.id = h.subject_id
        WHERE c.name LIKE ? ORDER BY h.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({
      ...row,
      questionIds: row.questionIds
        ? String(row.questionIds).split(",").map(Number)
        : [],
    }));
  });
}

export type SubmissionDbRecord = {
  id: number;
  homeworkId: number;
  /** The submitting student's login. */
  email: string;
  fileId: number | null;
  /** As stored: "66.00", or null until evaluated. */
  evaluatedMark: string | null;
  /** Who evaluated it: their login, or null. */
  evaluatedBy: string | null;
  /** The answers' marks in the questions' order: "2.00", or null. */
  answerMarks: (string | null)[];
  /** The answers' files, in the questions' order (null for none). */
  answerFileIds: (number | null)[];
};

/** The submissions to the homework of the classes named `prefix`…, oldest first. */
export function submissionsOf(prefix: string): Promise<SubmissionDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<SubmissionDbRecord, "answerMarks" | "answerFileIds"> & {
        answerMarks: string | null;
        answerFileIds: string | null;
      })[]
    >(
      `SELECT hs.id, hs.homework_id AS homeworkId, u.email,
              hs.file_id AS fileId,
              CAST(hs.evaluated_mark AS CHAR) AS evaluatedMark,
              (SELECT e.email FROM user e WHERE e.id = hs.evaluated_by)
                AS evaluatedBy,
              (SELECT GROUP_CONCAT(COALESCE(CAST(a.mark AS CHAR), 'null')
                        ORDER BY hq.sort_order)
                 FROM homework_answer a
                 JOIN homework_question hq
                   ON hq.homework_id = hs.homework_id
                  AND hq.question_id = a.question_id
                WHERE a.submission_id = hs.id) AS answerMarks,
              (SELECT GROUP_CONCAT(COALESCE(a.file_id, 'null')
                        ORDER BY hq.sort_order)
                 FROM homework_answer a
                 JOIN homework_question hq
                   ON hq.homework_id = hs.homework_id
                  AND hq.question_id = a.question_id
                WHERE a.submission_id = hs.id) AS answerFileIds
         FROM homework_submission hs
         JOIN homework h ON h.id = hs.homework_id
         JOIN class c ON c.id = h.class_id
         JOIN student st ON st.id = hs.student_id
         JOIN user u ON u.id = st.user_id
        WHERE c.name LIKE ? ORDER BY hs.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    const list = (value: string | null) =>
      value === null ? [] : String(value).split(",");
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      homeworkId: Number(row.homeworkId),
      fileId: row.fileId === null ? null : Number(row.fileId),
      answerMarks: list(row.answerMarks).map((m) => (m === "null" ? null : m)),
      answerFileIds: list(row.answerFileIds).map((f) =>
        f === "null" ? null : Number(f),
      ),
    }));
  });
}

export type AttendanceDbRecord = {
  id: number;
  /** "2026-12-19" */
  date: string;
  admissionNo: string;
  className: string;
  sectionName: string;
  /** Subject attendance only; null on daily records. */
  subjectName: string | null;
  status: string;
  note: string | null;
  createdBy: string;
  updatedBy: string;
};

/**
 * The daily (`table` "attendance") or subject attendance records whose
 * stored class is named `prefix`…, by date, roll and subject, with the
 * creator's and last editor's emails.
 */
export function attendanceOf(
  prefix: string,
  table: "attendance" | "subject_attendance" = "attendance",
): Promise<AttendanceDbRecord[]> {
  const subject =
    table === "subject_attendance"
      ? "(SELECT sb.name FROM subject sb WHERE sb.id = a.subject_id)"
      : "NULL";
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<AttendanceDbRecord[]>(
      `SELECT a.id, DATE_FORMAT(a.date, '%Y-%m-%d') AS date,
              st.admission_no AS admissionNo, c.name AS className,
              sec.name AS sectionName, ${subject} AS subjectName,
              a.status, a.note,
              (SELECT u.email FROM user u WHERE u.id = a.created_by)
                AS createdBy,
              (SELECT u.email FROM user u WHERE u.id = a.updated_by)
                AS updatedBy
         FROM ${table} a
         JOIN class c ON c.id = a.class_id
         JOIN section sec ON sec.id = a.section_id
         JOIN student st ON st.id = a.student_id
        WHERE c.name LIKE ?
        ORDER BY a.date, st.admission_no, a.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row, id: Number(row.id) }));
  });
}

export type LeaveRequestDbRecord = {
  id: number;
  admissionNo: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  status: string;
  description: string | null;
  hasAttachment: boolean;
  requestedBy: string;
  approvedBy: string | null;
  approvedAt: boolean;
  updatedBy: string;
};

/**
 * The leave requests of the students whose admission number starts with
 * `prefix`, oldest first, with the requester's, decider's and last
 * editor's emails.
 */
export function leaveRequestsOf(
  prefix: string,
): Promise<LeaveRequestDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<LeaveRequestDbRecord[]>(
      `SELECT lr.id, st.admission_no AS admissionNo, lt.name AS leaveType,
              DATE_FORMAT(lr.start_date, '%Y-%m-%d') AS startDate,
              DATE_FORMAT(lr.end_date, '%Y-%m-%d') AS endDate,
              lr.days, lr.status, lr.description,
              lr.attachment_file_id IS NOT NULL AS hasAttachment,
              (SELECT u.email FROM user u WHERE u.id = lr.requested_by)
                AS requestedBy,
              (SELECT u.email FROM user u WHERE u.id = lr.approved_by)
                AS approvedBy,
              lr.approved_at IS NOT NULL AS approvedAt,
              (SELECT u.email FROM user u WHERE u.id = lr.updated_by)
                AS updatedBy
         FROM leave_request lr
         JOIN student st ON st.id = lr.student_id
         JOIN leave_type lt ON lt.id = lr.leave_type_id
        WHERE st.admission_no LIKE ?
        ORDER BY lr.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      days: Number(row.days),
      hasAttachment: Boolean(Number(row.hasAttachment)),
      approvedAt: Boolean(Number(row.approvedAt)),
    }));
  });
}

export type AdmissionDbRecord = {
  id: number;
  applicationNo: string;
  lastName: string;
  status: string;
  /** The reviewer's email, or null. */
  reviewedBy: string | null;
  reviewed: boolean;
  /** "KIND:storage_key", by kind. */
  files: string[];
};

/** This run's online applications ("ZZ Test" + a last name with `prefix`). */
export function admissionsOf(prefix: string): Promise<AdmissionDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<AdmissionDbRecord, "files" | "reviewed"> & {
        reviewed: number | bigint;
        files: string | null;
      })[]
    >(
      `SELECT oa.id, oa.application_no AS applicationNo,
              oa.last_name AS lastName, oa.status,
              (SELECT u.email FROM user u WHERE u.id = oa.reviewed_by)
                AS reviewedBy,
              oa.reviewed_at IS NOT NULL AS reviewed,
              (SELECT GROUP_CONCAT(CONCAT(f.kind, ':', f.storage_key)
                        ORDER BY f.kind SEPARATOR ',')
                 FROM online_admission_file f
                WHERE f.online_admission_id = oa.id) AS files
         FROM online_admission oa
        WHERE oa.first_name = 'ZZ Test' AND oa.last_name LIKE ?
        ORDER BY oa.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      reviewed: Boolean(Number(row.reviewed)),
      files: row.files ? row.files.split(",") : [],
    }));
  });
}

/** Whether an application's file id exists (its row, not the stored file). */
export function admissionFileIds(applicationId: number): Promise<number[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ id: number }[]>(
      `SELECT id FROM online_admission_file
        WHERE online_admission_id = ? ORDER BY kind`,
      [applicationId],
    );
    return rows.map((row) => Number(row.id));
  });
}

export type FeesGroupDbRecord = {
  id: number;
  name: string;
  description: string | null;
  isOnlineAdmissionFee: boolean;
  status: string;
};

/** Every fees group, oldest first (A-43 lists them in this order). */
export function feesGroups(): Promise<FeesGroupDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<FeesGroupDbRecord, "isOnlineAdmissionFee"> & {
        isOnlineAdmissionFee: number | bigint;
      })[]
    >(
      `SELECT id, name, description,
              is_online_admission_fee AS isOnlineAdmissionFee, status
         FROM fees_group ORDER BY id`,
    );
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      isOnlineAdmissionFee: Boolean(Number(row.isOnlineAdmissionFee)),
    }));
  });
}

export type FeesTypeDbRecord = {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  status: string;
};

/** Every fees type, oldest first (A-44 lists them in this order). */
export function feesTypes(): Promise<FeesTypeDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<FeesTypeDbRecord[]>(
      "SELECT id, name, code, description, status FROM fees_type ORDER BY id",
    );
    return rows.map((row) => ({ ...row, id: Number(row.id) }));
  });
}

export type FeesMasterDbRecord = {
  id: number;
  /** The session's name, e.g. "2026". */
  session: string;
  group: string;
  type: string;
  /** "2027-01-14" */
  dueDate: string;
  /** The saved decimals as text: "120.00". */
  amount: string;
  fineType: "NONE" | "PERCENTAGE" | "FIXED";
  finePercentage: string;
  fineAmount: string;
  status: "ACTIVE" | "INACTIVE";
};

/** Every fees master, with its session, group and type names. */
export function feesMasters(): Promise<FeesMasterDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<FeesMasterDbRecord[]>(
      `SELECT m.id, s.name AS session, g.name AS \`group\`, t.name AS type,
              DATE_FORMAT(m.due_date, '%Y-%m-%d') AS dueDate,
              CAST(m.amount AS CHAR) AS amount, m.fine_type AS fineType,
              CAST(m.fine_percentage AS CHAR) AS finePercentage,
              CAST(m.fine_amount AS CHAR) AS fineAmount, m.status
         FROM fees_master m
         JOIN academic_session s ON s.id = m.session_id
         JOIN fees_group g ON g.id = m.fees_group_id
         JOIN fees_type t ON t.id = m.fees_type_id
        ORDER BY m.id`,
    );
    return rows.map((row) => ({ ...row, id: Number(row.id) }));
  });
}

export type FeesAssignDbRecord = {
  id: number;
  session: string;
  group: string;
  class: string;
  section: string;
  /** "MALE" | "FEMALE" | null */
  gender: string | null;
  category: string | null;
};

/** The fees assigns of the groups named `groupPrefix…`, oldest first. */
export function feesAssignsOf(
  groupPrefix: string,
): Promise<FeesAssignDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<FeesAssignDbRecord[]>(
      `SELECT a.id, s.name AS session, g.name AS \`group\`, c.name AS class,
              sec.name AS section, a.gender, cat.name AS category
         FROM fees_assign a
         JOIN academic_session s ON s.id = a.session_id
         JOIN fees_group g ON g.id = a.fees_group_id
         JOIN class c ON c.id = a.class_id
         JOIN section sec ON sec.id = a.section_id
         LEFT JOIN student_category cat ON cat.id = a.student_category_id
        WHERE g.name LIKE CONCAT(?, '%')
        ORDER BY a.id`,
      [groupPrefix],
    );
    return rows.map((row) => ({ ...row, id: Number(row.id) }));
  });
}

export type StudentFeeDbRecord = {
  assignId: number;
  admissionNo: string;
  type: string;
  /** The saved decimals as text: "100.00". */
  amount: string;
  discount: string;
  tax: string;
  paid: string;
  status: "UNPAID" | "PARTIAL" | "PAID";
};

/** The student fees of the groups named `groupPrefix…`, by student and type. */
export function studentFeesOf(
  groupPrefix: string,
): Promise<StudentFeeDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<StudentFeeDbRecord[]>(
      `SELECT f.fees_assign_id AS assignId, st.admission_no AS admissionNo,
              t.name AS type, CAST(f.amount AS CHAR) AS amount,
              CAST(f.discount AS CHAR) AS discount,
              CAST(f.tax_amount AS CHAR) AS tax,
              CAST(f.paid_amount AS CHAR) AS paid, f.status
         FROM student_fee f
         JOIN fees_assign a ON a.id = f.fees_assign_id
         JOIN fees_group g ON g.id = a.fees_group_id
         JOIN fees_master m ON m.id = f.fees_master_id
         JOIN fees_type t ON t.id = m.fees_type_id
         JOIN student st ON st.id = f.student_id
        WHERE g.name LIKE CONCAT(?, '%')
        ORDER BY st.admission_no, t.name`,
      [groupPrefix],
    );
    return rows.map((row) => ({ ...row, assignId: Number(row.assignId) }));
  });
}

export type FeePaymentDbRecord = {
  admissionNo: string;
  type: string;
  /** The saved decimals as text: "45.00". */
  amount: string;
  fine: string;
  totalPaid: string;
  method: "CASH" | "ONLINE" | "CHEQUE";
  referenceNo: string | null;
  /** "2026-12-21" */
  paymentDate: string;
  /** Reverted payments are kept, marked (Fees Collect never deletes one). */
  reverted: boolean;
};

/** The fee payments of the groups named `groupPrefix…`, oldest first. */
export function feePaymentsOf(
  groupPrefix: string,
): Promise<FeePaymentDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<
      (Omit<FeePaymentDbRecord, "reverted"> & { reverted: number | bigint })[]
    >(
      `SELECT st.admission_no AS admissionNo, t.name AS type,
              CAST(p.amount AS CHAR) AS amount, CAST(p.fine AS CHAR) AS fine,
              CAST(p.total_paid AS CHAR) AS totalPaid,
              p.payment_method AS method, p.reference_no AS referenceNo,
              DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS paymentDate,
              p.reverted_at IS NOT NULL AS reverted
         FROM fee_payment p
         JOIN student_fee f ON f.id = p.student_fee_id
         JOIN fees_assign a ON a.id = f.fees_assign_id
         JOIN fees_group g ON g.id = a.fees_group_id
         JOIN fees_master m ON m.id = f.fees_master_id
         JOIN fees_type t ON t.id = m.fees_type_id
         JOIN student st ON st.id = p.student_id
        WHERE g.name LIKE CONCAT(?, '%')
        ORDER BY p.id`,
      [groupPrefix],
    );
    return rows.map((row) => ({
      ...row,
      reverted: Number(row.reverted) === 1,
    }));
  });
}

/**
 * A-60 Due Fees with no filter: how many student fees in the session of
 * the group's fees assign are not PAID and due before `today`.
 */
export function dueFeeCount(group: string, today: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n
         FROM student_fee f
         JOIN fees_assign a ON a.id = f.fees_assign_id
         JOIN fees_master m ON m.id = f.fees_master_id
        WHERE f.status <> 'PAID'
          AND m.due_date < ?
          AND a.session_id = (SELECT a2.session_id
                                FROM fees_assign a2
                                JOIN fees_group g ON g.id = a2.fees_group_id
                               WHERE g.name = ?
                               LIMIT 1)`,
      [today, group],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

/** A-61 Fees Collection with no class: the active payments from `from` to `to`. */
export function activePaymentCount(from: string, to: string): Promise<number> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n
         FROM fee_payment
        WHERE reverted_at IS NULL AND payment_date BETWEEN ? AND ?`,
      [from, to],
    );
    return Number(rows[0]?.n ?? 0);
  });
}

export type AcademicSessionDbRecord = {
  name: string;
  status: string;
  isCurrent: number;
};

/** The academic session called `name`, or null if there is none. */
export function academicSessionNamed(
  name: string,
): Promise<AcademicSessionDbRecord | null> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<AcademicSessionDbRecord[]>(
      `SELECT name, status, is_current AS isCurrent
         FROM academic_session WHERE name = ?`,
      [name],
    );
    const row = rows[0];
    return row ? { ...row } : null;
  });
}

/** The names of the current academic sessions (one, as BR-G4 keeps it). */
export function currentSessionNames(): Promise<string[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<{ name: string }[]>(
      "SELECT name FROM academic_session WHERE is_current = 1 ORDER BY name",
    );
    return rows.map((row) => row.name);
  });
}

export type PromotionDbRecord = {
  admissionNo: string;
  fromSession: string;
  fromPlace: string;
  fromRollNo: number;
  toSession: string;
  toPlace: string;
  toRollNo: number;
  result: string;
  promotedBy: string;
};

/**
 * A-34: the promotions of the students whose Admission No starts with
 * `prefix`, oldest first. A place is "Class (Section)".
 */
export function promotionsOf(prefix: string): Promise<PromotionDbRecord[]> {
  return withTestDatabase(async (connection) => {
    const rows = await connection.query<PromotionDbRecord[]>(
      `SELECT s.admission_no AS admissionNo,
              fa.name AS fromSession,
              CONCAT(fc.name, ' (', fx.name, ')') AS fromPlace,
              p.from_roll_no AS fromRollNo,
              ta.name AS toSession,
              CONCAT(tc.name, ' (', tx.name, ')') AS toPlace,
              p.to_roll_no AS toRollNo,
              p.result, u.email AS promotedBy
         FROM student_promotion p
         JOIN student s ON s.id = p.student_id
         JOIN academic_session fa ON fa.id = p.from_session_id
         JOIN class fc ON fc.id = p.from_class_id
         JOIN section fx ON fx.id = p.from_section_id
         JOIN academic_session ta ON ta.id = p.to_session_id
         JOIN class tc ON tc.id = p.to_class_id
         JOIN section tx ON tx.id = p.to_section_id
         JOIN user u ON u.id = p.promoted_by
        WHERE s.admission_no LIKE ? ORDER BY p.id`,
      [`${prefix.replace(/[\\%_]/g, "\\$&")}%`],
    );
    return rows.map((row) => ({ ...row }));
  });
}
