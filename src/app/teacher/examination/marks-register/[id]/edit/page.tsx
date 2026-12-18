// T-09 Marks Register edit (no design of its own: the Add page's grid, filled
// in, the four choices locked). An id that is not a register of the working
// session shows 404.
import type { Metadata } from "next";
import { MarksRegisterEditPage } from "@/features/examination/marks-register/components/marks-register-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Marks Register" };

export default async function TeacherMarksRegisterEditPage({
  params,
}: PageProps<"/teacher/examination/marks-register/[id]/edit">) {
  await requireRole("teacher");
  return <MarksRegisterEditPage role="teacher" id={(await params).id} />;
}
