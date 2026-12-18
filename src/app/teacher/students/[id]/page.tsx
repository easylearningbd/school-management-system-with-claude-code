// T-18 Student Details (read-only): PRD §4.3 Students, the admin's details
// page (A-55, Student Details *.png) without Edit and Delete. A student
// outside teacherStudentScope (OQ-2) shows 404, as an unknown id does.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudentDetailsView } from "@/features/students/components/student-details";
import { getStudentDetails } from "@/features/students/students/queries";
import { parseDetailsTab } from "@/features/students/students/rules";
import { parsePageRequest } from "@/lib/pagination";
import { requireRole, teacherStudentScope } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Student Details" };

export default async function TeacherStudentDetailsPage({
  params,
  searchParams,
}: PageProps<"/teacher/students/[id]">) {
  await requireRole("teacher");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const sessionId = session?.id ?? null;
  const student = await getStudentDetails(id, sessionId, teacherStudentScope());
  if (!student) notFound();
  const query = await searchParams;
  return (
    <StudentDetailsView
      role="teacher"
      student={student}
      tab={parseDetailsTab(query)}
      page={parsePageRequest(query)}
      sessionId={sessionId}
    />
  );
}
