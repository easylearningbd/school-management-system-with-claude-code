"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { ACADEMIC_PATH, CLASS_SETUP_NOUNS } from "../../entities";
import type { ClassSetupRow } from "../schemas";

// A-05 Class Setup list (Class Setup.png): Sr No, Class, Sections as pills,
// Status, Action.

const COLUMNS: DataTableColumn<ClassSetupRow>[] = [
  {
    key: "class",
    header: "Class",
    rowHeader: true,
    className: "w-[18%] wrap-anywhere",
    cell: (row) => row.className,
  },
  {
    key: "sections",
    header: "Sections",
    className: "w-[34%]",
    cell: (row) => (
      <ul className="flex flex-wrap gap-1.5">
        {row.sections.map((section) => (
          <li key={section.id}>
            <Badge tone="neutral">{section.name}</Badge>
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type ClassSetupListProps = {
  list: ListPage<ClassSetupRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function ClassSetupList({ list, remove }: ClassSetupListProps) {
  return (
    <RecordList
      nouns={CLASS_SETUP_NOUNS}
      list={list}
      columns={COLUMNS}
      rowName={(row) => `${row.className} class setup`}
      describe={(row) =>
        `The setup of “${row.className}” will be deleted. The class and its sections are kept.`
      }
      editHref={(row) => `${ACADEMIC_PATH.classSetup}/${row.id}/edit`}
      remove={remove}
    />
  );
}
