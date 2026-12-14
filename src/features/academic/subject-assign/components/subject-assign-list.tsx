"use client";

import { Eye } from "lucide-react";
import { useState } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { ACADEMIC_PATH, SUBJECT_ASSIGN_NOUNS } from "../../entities";
import { CATEGORY_LABEL, TYPE_LABEL } from "../../subjects/rules";
import { subjectLabel } from "../rules";
import type { SubjectAssignItemRow, SubjectAssignRow } from "../schemas";

// A-09 Subject Assign list (Subject Assign 2.png): Sr No, Class (Section),
// Subject/teacher (an eye that opens the popup), Status, Action. The popup
// (Subject Assign View.png) lists the rows already loaded with the page.

type SubjectAssignListProps = {
  list: ListPage<SubjectAssignRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

const pairName = (row: SubjectAssignRow) =>
  `${row.className} (${row.sectionName})`;

export function SubjectAssignList({ list, remove }: SubjectAssignListProps) {
  const [viewing, setViewing] = useState<SubjectAssignRow | null>(null);

  const columns: DataTableColumn<SubjectAssignRow>[] = [
    {
      key: "class",
      header: "Class (Section)",
      rowHeader: true,
      className: "w-[34%] wrap-anywhere",
      cell: (row) => (
        <span className="flex flex-col">
          <span>{row.className}</span>
          {/* Not drawn in a flex column; it keeps the two names apart for
              screen readers ("Two A"). */}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            {row.sectionName}
          </span>
        </span>
      ),
    },
    {
      key: "subjects",
      header: "Subject/teacher",
      className: "w-[26%]",
      cell: (row) => (
        <IconButton
          label="View subjects and teachers"
          icon={<Icon icon={Eye} size={16} />}
          onClick={() => setViewing(row)}
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusPill status={row.status} />,
    },
  ];

  return (
    <>
      <RecordList
        nouns={SUBJECT_ASSIGN_NOUNS}
        list={list}
        columns={columns}
        rowName={(row) => `${pairName(row)} subject assign`}
        describe={(row) =>
          `The subjects and teachers of “${pairName(row)}” will be deleted. The class, section, subjects and teachers are kept.`
        }
        editHref={(row) => `${ACADEMIC_PATH.subjectAssign}/${row.id}/edit`}
        remove={remove}
      />
      <Dialog
        open={viewing !== null}
        title="Subject And Teacher"
        onClose={() => setViewing(null)}
        className="w-[860px]"
      >
        <SubjectTeacherTable items={viewing?.items ?? []} />
      </Dialog>
    </>
  );
}

/** The popup's table: Subject (with its category), Type, Teacher. */
function SubjectTeacherTable({
  items,
}: {
  items: readonly SubjectAssignItemRow[];
}) {
  const cell = "border-r border-border px-4 last:border-r-0";
  return (
    <div className="overflow-x-auto border-t border-border">
      <table className="w-full min-w-[480px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th
              scope="col"
              className={`${cell} h-11 w-[55%] font-medium text-muted-foreground`}
            >
              Subject
            </th>
            <th
              scope="col"
              className={`${cell} h-11 font-medium text-muted-foreground`}
            >
              Type
            </th>
            <th
              scope="col"
              className={`${cell} h-11 font-medium text-muted-foreground`}
            >
              Teacher
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.id}
              className="border-b border-border last:border-b-0"
            >
              <td className={`${cell} py-2.5`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="wrap-anywhere">
                    {subjectLabel(item.subjectName, item.subjectCode)}
                  </span>
                  <Badge tone="neutral">{CATEGORY_LABEL[item.category]}</Badge>
                </span>
              </td>
              <td className={`${cell} py-2.5`}>{TYPE_LABEL[item.type]}</td>
              <td className={`${cell} py-2.5 wrap-anywhere`}>
                {item.teacherName}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
