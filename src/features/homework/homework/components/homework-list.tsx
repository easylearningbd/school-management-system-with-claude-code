"use client";

import { CircleHelp, Eye } from "lucide-react";
import { useState } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { IconButton, IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import {
  HOMEWORK_NOUNS,
  type HomeworkEditorRole,
  homeworkEditPath,
  homeworkSubmissionsPath,
} from "../../entities";
import {
  HomeworkDocumentLink,
  HomeworkTypeBadge,
} from "../../components/homework-cells";
import type { HomeworkFilterOptions } from "../queries";
import type { HomeworkRow } from "../schemas";
import { HomeworkFilters } from "./homework-filters";
import { HomeworkQuestionsDialog } from "./homework-questions-dialog";

// A-26 Homework list (Homework 2.png): SL, Type, Class (Section), Subject,
// Date, Submission Date, Marks, Document and Action, with the filters in
// the card's header. Action: "?" (a quiz's questions), the eye (its
// submissions), the pencil and the trash.

const COLUMNS: DataTableColumn<HomeworkRow>[] = [
  {
    key: "type",
    header: "Type",
    className: "w-[9%]",
    cell: (row) => <HomeworkTypeBadge type={row.type} label={row.typeLabel} />,
  },
  {
    key: "classSection",
    header: "Class (Section)",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.classSection,
  },
  {
    key: "subject",
    header: "Subject",
    className: "wrap-anywhere",
    cell: (row) => row.subjectName,
  },
  {
    key: "date",
    header: "Date",
    className: "w-[10%] whitespace-nowrap",
    cell: (row) => row.date,
  },
  {
    key: "submissionDate",
    header: "Submission Date",
    className: "w-[12%] whitespace-nowrap",
    cell: (row) => row.submissionDate,
  },
  {
    key: "marks",
    header: "Marks",
    className: "w-[7%]",
    cell: (row) => row.marks,
  },
  {
    key: "document",
    header: "Document",
    className: "w-[10%]",
    cell: (row) => (
      <HomeworkDocumentLink document={row.document} name={row.name} />
    ),
  },
];

type HomeworkListProps = {
  role: HomeworkEditorRole;
  list: ListPage<HomeworkRow>;
  filters: HomeworkFilterOptions;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function HomeworkList({
  role,
  list,
  filters,
  remove,
}: HomeworkListProps) {
  const [viewing, setViewing] = useState<HomeworkRow | null>(null);
  return (
    <>
      <RecordList
        nouns={HOMEWORK_NOUNS}
        title="Homework"
        list={list}
        columns={COLUMNS}
        serialLabel="SL"
        rowName={(row) => row.name}
        editHref={(row) => homeworkEditPath(role, row.id)}
        remove={remove}
        tableClassName="min-w-[1100px]"
        actionClassName="w-48"
        headerAction={<HomeworkFilters options={filters} />}
        leadingActions={(row) => (
          <>
            {row.questions ? (
              <IconButton
                label={`Questions of ${row.name}`}
                icon={<Icon icon={CircleHelp} size={16} />}
                onClick={() => setViewing(row)}
              />
            ) : null}
            <IconLink
              label={`Submissions of ${row.name}`}
              icon={<Icon icon={Eye} size={16} />}
              href={homeworkSubmissionsPath(role, row.id)}
            />
          </>
        )}
      />
      <HomeworkQuestionsDialog
        questions={viewing?.questions ?? null}
        description={viewing?.name}
        onClose={() => setViewing(null)}
      />
    </>
  );
}
