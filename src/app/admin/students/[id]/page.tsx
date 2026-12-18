// A-55 Student Details: PRD §4.3 Students, Admin Dashboard/Student Details
// Profile.png (and the Guardian, Fees, Result, Exam, Attendance and Leave
// tabs). ?tab= chooses the tab; an id that is not a student shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudentDetailsView } from "@/features/students/components/student-details";
import { deleteStudent } from "@/features/students/students/actions";
import { getStudentDetails } from "@/features/students/students/queries";
import { parseDetailsTab } from "@/features/students/students/rules";
import { parsePageRequest } from "@/lib/pagination";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Student Details" };

export default async function StudentDetailsPage({
  params,
  searchParams,
}: PageProps<"/admin/students/[id]">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const sessionId = session?.id ?? null;
  const student = await getStudentDetails(id, sessionId);
  if (!student) notFound();
  const query = await searchParams;
  return (
    <StudentDetailsView
      role="admin"
      student={student}
      tab={parseDetailsTab(query)}
      page={parsePageRequest(query)}
      sessionId={sessionId}
      remove={deleteStudent}
    />
  );
}
