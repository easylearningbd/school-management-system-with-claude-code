"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { RecordTable } from "@/components/shared/record-table";
import { SearchBox } from "@/components/shared/search-box";
import { StatusPill } from "@/components/shared/status-pill";
import { PhotoAvatar } from "@/components/ui/avatar";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import type { ListPage } from "@/lib/pagination";
import { GUARDIAN_NOUNS, STUDENTS_PATH } from "../../entities";
import { SEARCH_MAX_LENGTH } from "../rules";
import type { GuardianRow } from "../schemas";

// The Parent List table (Guardian List.png): SL, Name, Childs, Phone, Email,
// Place Of Work, Position, Address, Status. The admin's list (A-53) adds the
// row checkboxes and Action; the teacher's (T-17) is the same, read-only.

const NOT_GIVEN = "N/A";

function orNotGiven(value: string | null): string {
  return value ?? NOT_GIVEN;
}

const COLUMNS: DataTableColumn<GuardianRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "min-w-44",
    cell: (row) => (
      <span className="flex items-center gap-3">
        <PhotoAvatar
          src={row.imageFileId === null ? null : fileUrl(row.imageFileId)}
        />
        <span className="wrap-anywhere">{row.name}</span>
      </span>
    ),
  },
  {
    key: "childs",
    header: "Childs",
    className: "min-w-48",
    cell: (row) =>
      row.children.length === 0 ? (
        NOT_GIVEN
      ) : (
        <ul>
          {row.children.map((child) => (
            <li key={child.admissionNo}>
              {child.name} - {child.admissionNo}
            </li>
          ))}
        </ul>
      ),
  },
  {
    key: "phone",
    header: "Phone",
    className: "whitespace-nowrap",
    cell: (row) => row.phone,
  },
  {
    key: "email",
    header: "Email",
    className: "wrap-anywhere",
    cell: (row) => orNotGiven(row.email),
  },
  {
    key: "placeOfWork",
    header: "Place Of Work",
    className: "wrap-anywhere",
    cell: (row) => orNotGiven(row.placeOfWork),
  },
  {
    key: "position",
    header: "Position",
    className: "wrap-anywhere",
    cell: (row) => orNotGiven(row.position),
  },
  {
    key: "address",
    header: "Address",
    className: "min-w-48 wrap-anywhere",
    cell: (row) => orNotGiven(row.address),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

const TITLE = "Parent List";
// Ten columns: below this the table scrolls sideways.
const TABLE_WIDTH = "min-w-275";

type GuardianListProps = {
  list: ListPage<GuardianRow>;
  /** deleteGuardian on the admin's list; left out, the list is read-only. */
  remove?: (id: unknown) => Promise<ActionResult>;
};

export function GuardianList({ list, remove }: GuardianListProps) {
  const search = (
    <SearchBox label="Search guardians" maxLength={SEARCH_MAX_LENGTH} />
  );
  if (!remove) {
    return (
      <RecordTable
        title={TITLE}
        list={list}
        columns={COLUMNS}
        serialLabel="SL"
        headerAction={search}
        tableClassName={TABLE_WIDTH}
      />
    );
  }
  return (
    <RecordList
      nouns={GUARDIAN_NOUNS}
      title={TITLE}
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      selectable
      headerAction={search}
      tableClassName={TABLE_WIDTH}
      // Names may repeat; the mobile number is unique, so buttons say both.
      rowName={(row) => `${row.name} (${row.phone})`}
      editHref={(row) => `${STUDENTS_PATH.guardians}/${row.id}/edit`}
      remove={remove}
    />
  );
}
