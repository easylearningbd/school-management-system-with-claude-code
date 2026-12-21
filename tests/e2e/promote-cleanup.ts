// The one place an e2e spec writes straight to the TEST database (CLAUDE.md
// §2; test-db.ts only reads). promote-students.spec.ts promotes its own
// students into the next session ("2027"), which the promotion creates, and
// academic-session.spec.ts expects only 2026 and 2025 on the next run. The
// app never deletes a promotion or a session, so this removes exactly what
// the spec made: the promotions of its students (Admission No "ZZPR-…")
// into that session, their enrollments there, then the session row, only if
// it is not the current one and nothing else uses it (every foreign key to
// it is Restrict, so the database refuses otherwise).
import * as mariadb from "mariadb";

const TEST_DATABASE = "school_test";
/** The Admission No prefix of promote-students.spec.ts's students. */
export const PROMOTE_ADMISSION = "ZZPR-";
/** MariaDB: a row is still referenced by a foreign key. */
const ROW_IS_REFERENCED = 1451;

export type PromoteCleanup = {
  promotions: number;
  enrollments: number;
  /** The session row was deleted. */
  sessionRemoved: boolean;
};

export async function removePromotionsInto(
  sessionName: string,
): Promise<PromoteCleanup> {
  const url = new URL(process.env.DATABASE_URL ?? "mysql://missing/");
  if (url.pathname !== `/${TEST_DATABASE}`) {
    throw new Error(`the promote clean-up runs only on ${TEST_DATABASE}`);
  }
  if (!/^\d{4}$/.test(sessionName)) {
    throw new Error(`not a session name: ${sessionName}`);
  }
  const connection = await mariadb.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: TEST_DATABASE,
  });
  try {
    await connection.beginTransaction();
    const sessions = await connection.query<
      { id: number; isCurrent: number }[]
    >(
      `SELECT id, is_current AS isCurrent FROM academic_session
        WHERE name = ? FOR UPDATE`,
      [sessionName],
    );
    const session = sessions[0];
    if (!session) {
      await connection.commit();
      return { promotions: 0, enrollments: 0, sessionRemoved: false };
    }
    const students = await connection.query<{ id: number }[]>(
      "SELECT id FROM student WHERE admission_no LIKE ? ORDER BY id FOR UPDATE",
      [`${PROMOTE_ADMISSION}%`],
    );
    const ids = students.map((student) => student.id);
    let promotions = 0;
    let enrollments = 0;
    if (ids.length > 0) {
      const list = ids.map(() => "?").join(", ");
      const removedPromotions = await connection.query<{
        affectedRows: number;
      }>(
        `DELETE FROM student_promotion
          WHERE to_session_id = ? AND student_id IN (${list})`,
        [session.id, ...ids],
      );
      promotions = removedPromotions.affectedRows;
      const removedEnrollments = await connection.query<{
        affectedRows: number;
      }>(
        `DELETE FROM student_enrollment
          WHERE session_id = ? AND student_id IN (${list})`,
        [session.id, ...ids],
      );
      enrollments = removedEnrollments.affectedRows;
    }
    let sessionRemoved = false;
    if (session.isCurrent === 0) {
      try {
        const removed = await connection.query<{ affectedRows: number }>(
          "DELETE FROM academic_session WHERE id = ? AND is_current = 0",
          [session.id],
        );
        sessionRemoved = removed.affectedRows === 1;
      } catch (error) {
        // Something else uses the session: it stays, and the spec says so.
        if (!(error instanceof mariadb.SqlError)) throw error;
        if (error.errno !== ROW_IS_REFERENCED) throw error;
      }
    }
    await connection.commit();
    return { promotions, enrollments, sessionRemoved };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}
