// A-31 Student List: PRD §4.3 Students, Admin Dashboard/Student List 2.png.
// The working session's students; ?class=, ?section=, ?department= and ?q=
// filter, ?page= and ?perPage= choose the rows; + Add Student and the
// pencils open the form, a name opens the details.
import { Download, PencilLine, Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { STUDENTS_PATH } from "@/features/students/entities";
import { deleteStudent } from "@/features/students/students/actions";
import { StudentList } from "@/features/students/students/components/student-list";
import {
  listStudents,
  studentListClasses,
  studentListDepartments,
} from "@/features/students/students/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Student List" };

export default async function StudentsPage({
  searchParams,
}: PageProps<"/admin/students">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const [list, classes, departments] = await Promise.all([
    listStudents(
      STUDENTS_PATH.students,
      await searchParams,
      session?.id ?? null,
    ),
    studentListClasses(),
    studentListDepartments(),
  ]);
  return (
    <>
      <PageHeader
        title="Student List"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Student List" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="lg"
              unavailable
              icon={<Icon icon={Download} size={16} />}
            >
              Export
            </Button>
            <Button
              variant="outline"
              size="lg"
              unavailable
              icon={<Icon icon={PencilLine} size={16} />}
            >
              Bulk Update
            </Button>
            <ButtonLink
              href={`${STUDENTS_PATH.students}/new`}
              size="lg"
              icon={<Icon icon={Plus} size={16} />}
            >
              Add Student
            </ButtonLink>
          </div>
        }
      />
      <StudentList
        list={list}
        classes={classes}
        departments={departments}
        remove={deleteStudent}
      />
    </>
  );
}
