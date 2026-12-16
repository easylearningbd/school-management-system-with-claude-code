// T-02 Student List (read-only): PRD §4.3 Students, Teacher Dashboard/
// Student List 2.png. The admin's list (A-31) without + Add Student, Bulk
// Update, checkboxes or Action; a name opens the details (T-18). Teachers
// see every student of the current session until OQ-2 scopes them
// (teacherStudentScope in permissions.ts).
import { Download } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { TEACHER_STUDENTS_PATH } from "@/features/students/entities";
import { StudentList } from "@/features/students/students/components/student-list";
import {
  listStudents,
  studentListClasses,
  studentListDepartments,
} from "@/features/students/students/queries";
import { requireRole, teacherStudentScope } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Student List" };

export default async function TeacherStudentsPage({
  searchParams,
}: PageProps<"/teacher/students">) {
  await requireRole("teacher");
  const session = await getWorkingSession();
  const [list, classes, departments] = await Promise.all([
    listStudents(
      TEACHER_STUDENTS_PATH.students,
      await searchParams,
      session?.id ?? null,
      teacherStudentScope(),
    ),
    studentListClasses(),
    studentListDepartments(),
  ]);
  return (
    <>
      <PageHeader
        title="Student List"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.teacher },
          { label: "Student List" },
        ]}
        actions={
          <Button
            variant="outline"
            size="lg"
            unavailable
            icon={<Icon icon={Download} size={16} />}
          >
            Export
          </Button>
        }
      />
      <StudentList list={list} classes={classes} departments={departments} />
    </>
  );
}
