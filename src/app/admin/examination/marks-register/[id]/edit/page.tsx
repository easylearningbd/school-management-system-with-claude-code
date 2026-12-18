// A-24 Marks Register edit (no design of its own: the Add page's grid, filled
// in, the four choices locked). An id that is not a register of the working
// session shows 404.
import type { Metadata } from "next";
import { MarksRegisterEditPage } from "@/features/examination/marks-register/components/marks-register-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Marks Register" };

export default async function AdminMarksRegisterEditPage({
  params,
}: PageProps<"/admin/examination/marks-register/[id]/edit">) {
  await requireRole("admin");
  return <MarksRegisterEditPage role="admin" id={(await params).id} />;
}
