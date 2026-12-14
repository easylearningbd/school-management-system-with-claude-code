// A-03 Section: PRD §4.3, docs/reference/screenshots/Section.png.
// Same as A-02 Class: ?page= and ?perPage= choose the rows; editing happens
// in the left form; row checkboxes for bulk delete.
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import {
  createSection,
  deleteSection,
  deleteSections,
  updateSection,
} from "@/features/academic/actions";
import { SECTION_NOUNS } from "@/features/academic/entities";
import { listSections } from "@/features/academic/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Section" };

export default async function SectionsPage({
  searchParams,
}: PageProps<"/admin/academic/sections">) {
  await requireRole("admin");
  const list = await listSections(await searchParams);
  return (
    <NameStatusPage
      nouns={SECTION_NOUNS}
      list={list}
      actions={{
        create: createSection,
        update: updateSection,
        remove: deleteSection,
        removeMany: deleteSections,
      }}
    />
  );
}
