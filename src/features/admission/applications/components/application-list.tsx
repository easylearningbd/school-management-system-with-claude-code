"use client";

import { Eye, ListChecks, Trash2 } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { InitialsAvatar, PhotoAvatar } from "@/components/ui/avatar";
import { IconButton, IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import { initialsOf } from "@/lib/format";
import type { ListPage } from "@/lib/pagination";
import { admissionFileUrl, admissionViewPath } from "../../entities";
import type { ApplicationClassChoice, ApplicationRow } from "../schemas";
import { AdmissionStatusBadge } from "./admission-status-badge";
import { ApplicationFilters } from "./application-filters";
import { useApplicationDialogs } from "./use-application-dialogs";

// A-35 Online Admission (online-admission-applications.html in our design
// system): SL, Student Name (photo or initials, the name, the application
// no), Class (Section) with the session, Guardian Name, Guardian Phone,
// Submitted Date, Status and Action (View, Change status, Delete).

const COLUMNS: DataTableColumn<ApplicationRow>[] = [
  {
    key: "student",
    header: "Student Name",
    rowHeader: true,
    className: "min-w-56",
    cell: (row) => (
      <span className="flex items-center gap-3">
        {row.photoFileId === null ? (
          <InitialsAvatar initials={initialsOf(row.studentName)} size="sm" />
        ) : (
          <PhotoAvatar src={admissionFileUrl(row.photoFileId)} />
        )}
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold wrap-anywhere text-heading">
            {row.studentName}
          </span>
          <span className="text-xs text-foreground tabular-nums">
            {row.applicationNo}
          </span>
        </span>
      </span>
    ),
  },
  {
    key: "class",
    header: "Class (Section)",
    // Long class or section names wrap, so Status and Action stay in view.
    className: "min-w-36 wrap-anywhere",
    cell: (row) => (
      <span className="flex flex-col">
        <span>{`${row.className} (${row.sectionName})`}</span>
        <span className="text-xs text-muted-foreground">{row.sessionName}</span>
      </span>
    ),
  },
  {
    key: "guardianName",
    header: "Guardian Name",
    className: "wrap-anywhere",
    cell: (row) => row.guardianName,
  },
  {
    key: "guardianPhone",
    header: "Guardian Phone",
    className: "whitespace-nowrap tabular-nums",
    cell: (row) => row.guardianPhone,
  },
  {
    key: "submitted",
    header: "Submitted Date",
    className: "whitespace-nowrap tabular-nums",
    cell: (row) => row.submittedOn,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <AdmissionStatusBadge status={row.status} />,
  },
];

/** Names may repeat; the number is unique, so buttons say both. */
const rowName = (row: ApplicationRow) =>
  `${row.studentName} (${row.applicationNo})`;

type ApplicationListProps = {
  list: ListPage<ApplicationRow>;
  classes: readonly ApplicationClassChoice[];
  change: (input: unknown) => Promise<ActionResult>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function ApplicationList({
  list,
  classes,
  change,
  remove,
}: ApplicationListProps) {
  const { askStatus, askDelete, deleting, dialogs } = useApplicationDialogs({
    change,
    remove,
  });

  const columns: DataTableColumn<ApplicationRow>[] = [
    ...COLUMNS,
    {
      key: "action",
      header: "Action",
      className: "w-36 text-right",
      cell: (row) => (
        <div className="inline-flex items-center gap-2">
          <IconLink
            label={`View ${rowName(row)}`}
            icon={<Icon icon={Eye} size={16} />}
            href={admissionViewPath(row.id)}
          />
          <IconButton
            label={`Change status of ${rowName(row)}`}
            icon={<Icon icon={ListChecks} size={16} />}
            disabled={deleting}
            onClick={() => askStatus(row)}
          />
          <IconButton
            label={`Delete ${rowName(row)}`}
            tone="danger"
            icon={<Icon icon={Trash2} size={16} />}
            disabled={deleting}
            onClick={() => askDelete(row)}
          />
        </div>
      ),
    },
  ];

  return (
    <>
      <RecordTable
        title="Online Admission"
        list={list}
        columns={columns}
        serialLabel="SL"
        headerAction={<ApplicationFilters classes={classes} />}
        tableClassName="min-w-[1100px]"
      />
      {dialogs}
    </>
  );
}
