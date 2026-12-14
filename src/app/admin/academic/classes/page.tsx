// A-02 Class: PRD §4.3, docs/reference/screenshots/Class.png.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import {
  createClass,
  deleteClass,
  deleteClasses,
  updateClass,
} from "@/features/academic/actions";
import { CLASS_NOUNS } from "@/features/academic/entities";
import { listClasses } from "@/features/academic/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class" };

export default async function ClassesPage({
  searchParams,
}: PageProps<"/admin/academic/classes">) {
  await requireRole("admin");
  const list = await listClasses(await searchParams);
  return (
    <NameStatusPage
      nouns={CLASS_NOUNS}
      list={list}
      actions={{
        create: createClass,
        update: updateClass,
        remove: deleteClass,
        removeMany: deleteClasses,
      }}
    />
  );
}
