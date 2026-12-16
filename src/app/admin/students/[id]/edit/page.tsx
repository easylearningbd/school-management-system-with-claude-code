// A-32 Student Edit: PRD §4.3 Students, Admin Dashboard/Student Edit.png. The
// create form at /[id]/edit, filled in, with the working session's class,
// section, shift and roll. The student's own department, class, shift,
// category and guardian stay offered even when inactive. An id that is not
// a student shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateStudent } from "@/features/students/students/actions";
import { StudentForm } from "@/features/students/students/components/student-form";
import {
  getStudentForEdit,
  listSiblings,
  studentFormOptions,
} from "@/features/students/students/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Student Edit" };

export default async function EditStudentPage({
  params,
}: PageProps<"/admin/students/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const student = await getStudentForEdit(id, session?.id ?? null);
  if (!student) notFound();
  const [options, siblings] = await Promise.all([
    studentFormOptions({
      departmentId: student.departmentId,
      classId: student.enrollment?.classId,
      sectionId: student.enrollment?.sectionId,
      shiftId: student.enrollment?.shiftId,
      studentCategoryId: student.studentCategoryId,
      guardianId: student.guardianId,
    }),
    listSiblings(student.guardianId, student.id, session?.id ?? null),
  ]);
  return (
    <StudentForm
      student={student}
      options={options}
      initialSiblings={siblings}
      save={updateStudent.bind(null, student.id)}
    />
  );
}
