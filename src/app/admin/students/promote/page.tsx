// A-34 Promote Students ("Promote List"): PRD §4.3, Promote Students 2.png.
// Admin only. ?class=&section= (the working session's class-section the
// students are in), ?session= (SAME or NEXT) and ?toClass=&toSection= choose
// the list; Promote moves the ticked students (BR-P9).
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { STUDENTS_PATH } from "@/features/students/entities";
import { PromoteFilters } from "@/features/students/promotion/components/promote-filters";
import { PromoteList } from "@/features/students/promotion/components/promote-list";
import {
  promoteList,
  promoteOptions,
} from "@/features/students/promotion/queries";
import { parsePromoteSearch } from "@/features/students/promotion/schemas";
import { requireRole } from "@/lib/permissions";
import { getSessionBar } from "@/lib/session";

export const metadata: Metadata = { title: "Promote List" };

const TITLE = "Promote List";

export default async function PromoteStudentsPage({
  searchParams,
}: PageProps<"/admin/students/promote">) {
  await requireRole("admin");
  const header = (
    <PageHeader
      title={TITLE}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: TITLE },
      ]}
    />
  );
  const { working, options } = await getSessionBar();
  if (!working) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={SESSION_MESSAGES.none} message="" />
        </Card>
      </>
    );
  }

  const session = {
    ...working,
    isCurrent: options.some((o) => o.id === working.id && o.isCurrent),
  };
  const choices = await promoteOptions(session);
  const parsed = parsePromoteSearch(await searchParams, choices);
  const list = parsed.search
    ? await promoteList(session.id, parsed.search, choices.next)
    : null;
  const chosen = parsed.search
    ? choices.sessions.find((s) => s.value === parsed.search?.target)
    : undefined;
  // A new search (or an odd URL) mounts the card again with its values.
  const searchKey = JSON.stringify([session.id, parsed.values, parsed.errors]);

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Promote Student" />
          <PromoteFilters
            key={searchKey}
            path={STUDENTS_PATH.promote}
            classes={choices.classes}
            sessions={choices.sessions}
            values={parsed.values}
            errors={parsed.errors}
          />
        </Card>
        {parsed.search && list ? (
          <PromoteList
            // After a promotion the list starts again from the database.
            key={`${searchKey}:${list.rows.map((r) => `${r.id}-${r.rollNo}`).join(",")}`}
            sessionId={session.id}
            search={parsed.search}
            data={list}
            nextName={
              parsed.search.target === "NEXT"
                ? (choices.next?.name ?? null)
                : null
            }
            hint={chosen?.hint ?? null}
          />
        ) : null}
      </div>
    </>
  );
}
