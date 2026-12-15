// A-32 Student Create: PRD §4.3 Students, Admin Dashboard/Student Create 2.png.
import type { Metadata } from "next";
import { createStudent } from "@/features/students/students/actions";
import { StudentForm } from "@/features/students/students/components/student-form";
import { studentFormOptions } from "@/features/students/students/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Student Create" };

export default async function NewStudentPage() {
  await requireRole("admin");
  return (
    <StudentForm
      student={null}
      options={await studentFormOptions()}
      initialSiblings={[]}
      save={createStudent}
    />
  );
}
