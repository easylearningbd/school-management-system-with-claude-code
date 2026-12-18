// A-26 Homework list and A-27 Homework Add / Edit, one set of pages for
// admins and teachers (OQ-10). Each route checks its own role and renders
// one of these. Session-scoped: the working session's homework only.
import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { type HomeworkEditorRole, homeworkNewPath } from "../../entities";
import { createHomework, deleteHomework, updateHomework } from "../actions";
import {
  getHomeworkForEdit,
  homeworkFilterOptions,
  homeworkFormOptions,
  listHomework,
} from "../queries";
import { HomeworkForm } from "./homework-form";
import { HomeworkList } from "./homework-list";

/** Homework 2.png: newest date first, with the card's filters. */
export async function HomeworkListPage({
  role,
  searchParams,
}: {
  role: HomeworkEditorRole;
  searchParams: SearchParams;
}) {
  const session = await getWorkingSession();
  const sessionId = session?.id ?? null;
  const filters = await homeworkFilterOptions(role, sessionId);
  const list = await listHomework(role, searchParams, sessionId, filters);
  return (
    <>
      <PageHeader
        title="Homework"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Homework" },
        ]}
        actions={
          <ButtonLink
            href={homeworkNewPath(role)}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Homework
          </ButtonLink>
        }
      />
      <HomeworkList
        role={role}
        list={list}
        filters={filters}
        remove={deleteHomework}
      />
    </>
  );
}

/** Homework Add Document.png, Homework Add Quiz.png. */
export async function NewHomeworkPage({ role }: { role: HomeworkEditorRole }) {
  const session = await getWorkingSession();
  const options = await homeworkFormOptions(session?.id ?? null);
  return (
    <HomeworkForm
      role={role}
      homework={null}
      options={options}
      save={createHomework}
    />
  );
}

/**
 * The add form, filled in. An id that is not a homework of the working
 * session shows 404.
 */
export async function EditHomeworkPage({
  role,
  id: rawId,
}: {
  role: HomeworkEditorRole;
  id: string;
}) {
  const id = parseRecordId(rawId);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const homework = await getHomeworkForEdit(role, id, session?.id ?? null);
  if (!homework) notFound();
  const options = await homeworkFormOptions(session?.id ?? null, homework);
  return (
    <HomeworkForm
      role={role}
      homework={homework}
      options={options}
      save={updateHomework.bind(null, homework.id)}
    />
  );
}
