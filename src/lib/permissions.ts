// Who may open what (PRD §2.3, §3.6). Every protected layout, page, server
// action and route handler calls requireRole(); the proxy is only a shortcut.
import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import {
  DASHBOARD_PATH,
  isRole,
  loginRedirectPath,
  REQUEST_PATH_HEADER,
  type Role,
} from "@/features/auth/rules";
import { PASSWORD_PATH } from "@/features/profile/rules";
import type { Prisma } from "@/generated/prisma/client";
import { mustReplacePassword } from "@/lib/account-status";
import { auth, type AuthSession } from "@/lib/auth";
import type { ClassSectionInSession, FileUse } from "@/lib/uploads";

export type SignedIn<R extends Role = Role> = Omit<AuthSession, "user"> & {
  user: AuthSession["user"] & { role: R };
};

/**
 * The request's headers for Better Auth, with the Cookie header taken from
 * cookies(). A server action that sets a cookie makes Next render the page
 * again in the same request: cookies() then has the new values, but headers()
 * still has what the browser sent. Update Password ends the old session and
 * sets a new one, so the browser's header would read as signed out there and
 * send the user to the login page.
 */
async function sessionHeaders(): Promise<Headers> {
  const result = new Headers(await headers());
  const cookieHeader = (await cookies()).toString();
  if (cookieHeader === "") result.delete("cookie");
  else result.set("cookie", cookieHeader);
  return result;
}

/**
 * The signed-in user for this request, or null. Cached per request, so a
 * layout and its page share one database lookup.
 */
export const getCurrentUser = cache(async (): Promise<SignedIn | null> => {
  const session = await auth.api.getSession({
    headers: await sessionHeaders(),
  });
  if (!session) return null;
  const role: unknown = session.user.role;
  // A role outside the known three can only come from a bad database edit;
  // such an account gets no access anywhere, as if signed out.
  if (!isRole(role)) return null;
  return { ...session, user: { ...session.user, role } };
});

function hasRole<R extends Role>(
  current: SignedIn,
  allowed: readonly R[],
): current is SignedIn<R> {
  return (allowed as readonly Role[]).includes(current.user.role);
}

/**
 * Whether this student or teacher must choose a new password before
 * anything else: the admin gave the default password (PRD §3.5, OQ-23,
 * OQ-24). False for admins and for users without a student or staff
 * record. Cached per request.
 */
export const mustChangePassword = cache(
  (userId: string, role: Role): Promise<boolean> =>
    mustReplacePassword(userId, role),
);

/** The areas whose users can be given the default password. */
const FORCED_CHANGE_ROLES: readonly Role[] = ["student", "teacher"];

/**
 * For an area layout: lets the request through only for a signed-in user
 * with one of `allowed`. Signed out: redirect to the right login page, with
 * a way back. Wrong role: redirect to the user's own dashboard.
 *
 * A layout is not rendered again when the user moves between its pages, and
 * the browser keeps what it gave last time, a redirect included. So nothing
 * here may depend on which page is open: a redirect to a page under the same
 * layout would be replayed on that page too, in an endless loop. The forced
 * password change is therefore left to requireRole, which every page calls.
 */
export async function requireAreaRole<R extends Role>(
  ...allowed: [R, ...R[]]
): Promise<SignedIn<R>> {
  const current = await getCurrentUser();
  if (!current) {
    const requested = (await headers()).get(REQUEST_PATH_HEADER);
    redirect(loginRedirectPath(allowed, requested));
  }
  if (!hasRole(current, allowed)) redirect(DASHBOARD_PATH[current.user.role]);
  return current;
}

/**
 * For every page, server action and route handler: requireAreaRole, and a
 * student or teacher who must change the default password is sent to
 * Update Password from every other page and action of their area.
 */
export async function requireRole<R extends Role>(
  ...allowed: [R, ...R[]]
): Promise<SignedIn<R>> {
  const current = await requireAreaRole(...allowed);
  const { id, role } = current.user;
  if (
    FORCED_CHANGE_ROLES.includes(role) &&
    (await mustChangePassword(id, role))
  ) {
    // The proxy sets this header on every page and action request of the
    // areas (an action posts to its page's path). Missing, it counts as
    // another page, so the redirect fails closed.
    const requested = (await headers()).get(REQUEST_PATH_HEADER) ?? "";
    const path = requested.split("?")[0];
    if (path !== PASSWORD_PATH[role]) redirect(PASSWORD_PATH[role]);
  }
  return current;
}

/**
 * The guardians a teacher sees on T-17 (PRD §2.2, OQ-2 teacher scope): every
 * guardian for now. When OQ-2 limits teachers to their own classes, this is
 * the one place to narrow it, with canViewFile below.
 */
export function teacherGuardianScope(): Prisma.GuardianWhereInput {
  return {};
}

/**
 * The students a teacher sees on T-02 and T-18 (PRD §2.2, OQ-2 teacher
 * scope): every student for now. When OQ-2 limits teachers to the class
 * sections they teach (Subject Assign), this is the one place to narrow
 * it, with canViewFile below for the students' photos.
 */
export function teacherStudentScope(): Prisma.StudentWhereInput {
  return {};
}

/**
 * The class routine periods a teacher reads and edits on T-04 / T-05 (PRD
 * §2.2; OQ-3: the same rights as admins; OQ-2 teacher scope): every class
 * for now. When OQ-2 limits teachers to the class-sections they teach, this
 * is the one place to narrow it.
 */
export function teacherRoutineScope(): Prisma.ClassRoutineWhereInput {
  return {};
}

/**
 * The exam routines a teacher reads and edits on T-06 / T-07 (OQ-3: the
 * same rights as admins; OQ-2): every class for now, narrowed here with
 * teacherRoutineScope when OQ-2 is answered.
 */
export function teacherExamRoutineScope(): Prisma.ExamRoutineWhereInput {
  return {};
}

/**
 * The exam assigns whose marks a teacher reads and enters on T-08 / T-09
 * (OQ-3: the same rights as admins; OQ-2): every class for now. When OQ-2
 * limits teachers to the class-sections they teach, this is the one place
 * to narrow it (a register is reached through its assign).
 */
export function teacherMarksScope(): Prisma.ExamAssignWhereInput {
  return {};
}

/**
 * The homework a teacher reads, adds, edits, deletes and marks on T-10 and
 * the Submissions page (OQ-10: the same rights as admins; OQ-2): every
 * class for now. When OQ-2 limits teachers to the class-sections they
 * teach, this is the one place to narrow it (submissions are reached
 * through their homework; questions are shared by all, OQ-11).
 */
export function teacherHomeworkScope(): Prisma.HomeworkWhereInput {
  return {};
}

/**
 * The enrollments whose attendance a teacher takes and reads on the
 * attendance pages (OQ-21: the same rights as admins; OQ-2): every class
 * for now. When OQ-2 limits teachers to the class-sections they teach,
 * this is the one place to narrow it.
 */
export function teacherAttendanceScope(): Prisma.StudentEnrollmentWhereInput {
  return {};
}

/**
 * Whether `user` may open a stored file (/api/files/[id], PRD §8.1). Admins
 * see every file. Teachers see guardian and student photos, as they see the
 * guardian (T-17) and student (T-02) lists, and every homework file (OQ-2:
 * they work on all classes, as admins), but no documents and no staff
 * photos (the Staff list is admin only). A student sees their own photo,
 * their own submission and answer files, and the document of an Active
 * homework for `classSection`: the class-section the student gets homework
 * in, in that homework's session (the caller looks it up; null for none).
 * A leave request's attachment is the requesting student's and the
 * admins' only: no teacher sees it. A file used as a document or a staff
 * photo is never shown to anyone but an admin, even if it were also used
 * as another photo.
 */
export function canViewFile(
  user: { id: string; role: Role },
  file: { use: FileUse },
  classSection: ClassSectionInSession | null = null,
): boolean {
  const {
    guardianImage,
    studentImageOf,
    staffImage,
    document,
    homeworkDocument,
    submissionFileOf,
    leaveAttachmentOf,
  } = file.use;
  const adminOnly = document || staffImage;
  switch (user.role) {
    case "admin":
      return true;
    case "teacher":
      return (
        !adminOnly &&
        leaveAttachmentOf === null &&
        (guardianImage ||
          studentImageOf !== null ||
          homeworkDocument !== null ||
          submissionFileOf !== null)
      );
    case "student":
      return (
        !adminOnly &&
        (leaveAttachmentOf === null || leaveAttachmentOf === user.id) &&
        (studentImageOf === user.id ||
          submissionFileOf === user.id ||
          leaveAttachmentOf === user.id ||
          (homeworkDocument !== null &&
            homeworkDocument.active &&
            classSection !== null &&
            homeworkDocument.sessionId === classSection.sessionId &&
            homeworkDocument.classId === classSection.classId &&
            homeworkDocument.sectionId === classSection.sectionId))
      );
    default:
      return false;
  }
}
