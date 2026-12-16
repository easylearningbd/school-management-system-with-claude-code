"use client";

import { Settings, ShieldCheck } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { StatusPill } from "@/components/shared/status-pill";
import { PhotoAvatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import type { ListPage } from "@/lib/pagination";
import { STAFF_NOUNS, staffEditPath } from "../../entities";
import { STAFF_MESSAGES, STAFF_ROLE_LABEL } from "../rules";
import type { StaffFormOptions, StaffRow } from "../schemas";
import { StaffFilters } from "./staff-filters";

// The Staff table (Staff 2.png): the design's checkboxes, SL, Staff Id,
// Name (photo and name), Roles, Departments, Designation, Email, Phone,
// Status and Action. A teacher made by the seed has no staff row yet: Staff
// Id "—", Departments and Designation "N/A". The shield and gear have no
// defined use yet (OQ-23): shown, disabled.

const NA = "N/A";
const NO_STAFF_ID = "—";
// Eleven columns: below this the table scrolls sideways.
const TABLE_WIDTH = "min-w-300";

const COLUMNS: DataTableColumn<StaffRow>[] = [
  {
    key: "staffCode",
    header: "Staff Id",
    className: "whitespace-nowrap",
    cell: (row) => row.staffCode ?? NO_STAFF_ID,
  },
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "min-w-48",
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
    key: "role",
    header: "Roles",
    cell: () => STAFF_ROLE_LABEL.TEACHER,
  },
  {
    key: "department",
    header: "Departments",
    className: "wrap-anywhere",
    cell: (row) => row.departmentName ?? NA,
  },
  {
    key: "designation",
    header: "Designation",
    className: "wrap-anywhere",
    cell: (row) => row.designationName ?? NA,
  },
  {
    key: "email",
    header: "Email",
    className: "wrap-anywhere",
    cell: (row) => row.email,
  },
  {
    key: "phone",
    header: "Phone",
    className: "min-w-32",
    cell: (row) => row.phone ?? NA,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

function NotAvailable({ icon }: { icon: typeof Settings }) {
  return (
    <IconButton
      label={STAFF_MESSAGES.notAvailable}
      icon={<Icon icon={icon} size={16} />}
      disabled
    />
  );
}

type StaffListProps = {
  list: ListPage<StaffRow>;
  /** The Select Department and Select Designation filters' choices. */
  filters: StaffFormOptions;
  remove: (userId: unknown) => Promise<ActionResult>;
};

export function StaffList({ list, filters, remove }: StaffListProps) {
  return (
    <RecordList
      nouns={STAFF_NOUNS}
      title="Staff"
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      selectable
      headerAction={<StaffFilters options={filters} />}
      tableClassName={TABLE_WIDTH}
      // Names may repeat; the email is unique, so buttons say both.
      rowName={(row) => `${row.name} (${row.email})`}
      confirmTitle={(row) => `Delete ${row.name}?`}
      describe={() => STAFF_MESSAGES.deleteAlso}
      editHref={(row) => staffEditPath(row.id)}
      remove={remove}
      moreActions={() => (
        <>
          <NotAvailable icon={ShieldCheck} />
          <NotAvailable icon={Settings} />
        </>
      )}
      actionClassName="w-48"
    />
  );
}
