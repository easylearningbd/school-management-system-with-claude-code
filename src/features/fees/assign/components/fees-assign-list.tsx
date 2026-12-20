"use client";

import { Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { SearchBox } from "@/components/shared/search-box";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { FEES_ASSIGN_NOUNS, FEES_PATH } from "../../entities";
import { getFeesAssignView } from "../actions";
import { FEES_ASSIGN_MESSAGES as M, SPECIAL_DISCOUNT } from "../rules";
import type { FeesAssignRow, FeesAssignViewRow } from "../schemas";

// Fees Assign list (Fees Assign 2.png): SL, Group, Class (Section), Category,
// Gender, Students List (the eye: the Students List modal, Fees Assign
// Students 2.png) and Action (pencil: Edit, trash: Delete), with "Search" in
// the card's header. Category and Gender are the filters the assign was
// saved with, "N/A" for none.

const nameOf = (row: FeesAssignRow) => `${row.group} – ${row.classSection}`;

type FeesAssignListProps = {
  list: ListPage<FeesAssignRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

type Viewing = { row: FeesAssignRow; rows: FeesAssignViewRow[] | null };

export function FeesAssignList({ list, remove }: FeesAssignListProps) {
  const router = useRouter();
  const [viewing, setViewing] = useState<Viewing | null>(null);

  async function view(row: FeesAssignRow): Promise<void> {
    setViewing({ row, rows: null });
    try {
      const result = await getFeesAssignView(row.id);
      if (result.ok && result.data) {
        setViewing({ row, rows: result.data.rows });
        return;
      }
      toast.error(result.ok ? M.loadFailed : result.error);
      // Deleted meanwhile: the list is out of date.
      if (!result.ok && result.code === "NOT_FOUND") router.refresh();
    } catch {
      toast.error(M.loadFailed);
    }
    setViewing(null);
  }

  const columns: DataTableColumn<FeesAssignRow>[] = [
    {
      key: "group",
      header: "Group",
      rowHeader: true,
      className: "min-w-36 wrap-anywhere",
      cell: (row) => row.group,
    },
    {
      key: "classSection",
      header: "Class (Section)",
      className: "min-w-32 wrap-anywhere",
      cell: (row) => row.classSection,
    },
    {
      key: "category",
      header: "Category",
      className: "wrap-anywhere",
      cell: (row) => row.category,
    },
    {
      key: "gender",
      header: "Gender",
      className: "whitespace-nowrap",
      cell: (row) => row.gender,
    },
    {
      key: "students",
      header: "Students List",
      className: "w-40",
      cell: (row) => (
        <IconButton
          label={`View the students of ${nameOf(row)}`}
          icon={<Icon icon={Eye} size={16} />}
          className="size-9 border-info-border text-info-text"
          disabled={viewing !== null}
          onClick={() => void view(row)}
        />
      ),
    },
  ];

  return (
    <>
      <RecordList
        nouns={FEES_ASSIGN_NOUNS}
        list={list}
        columns={columns}
        serialLabel="SL"
        rowName={nameOf}
        confirmTitle={(row) => M.confirmDelete(row.group, row.classSection)}
        describe={(row) => M.deleteDetail(row.students)}
        editHref={(row) => FEES_PATH.editAssign(row.id)}
        remove={remove}
        tableClassName="min-w-[900px]"
        headerAction={
          <SearchBox label="Search fees assigns" placeholder="Search" />
        }
      />
      <Dialog
        open={viewing !== null}
        title={M.viewTitle}
        description={viewing ? nameOf(viewing.row) : undefined}
        onClose={() => setViewing(null)}
        className="w-[1100px]"
        footer={
          <Button variant="outline" onClick={() => setViewing(null)}>
            Close
          </Button>
        }
      >
        <div className="max-h-[60vh] overflow-auto border-t border-border">
          {viewing?.rows ? (
            <StudentsTable rows={viewing.rows} title={nameOf(viewing.row)} />
          ) : (
            <p
              role="status"
              className="py-8 text-center text-sm text-muted-foreground"
            >
              {M.loading}
            </p>
          )}
        </div>
      </Dialog>
    </>
  );
}

const HEADERS = [
  "Admission No",
  "Student Name",
  "Class (Section)",
  "Fees Type",
  "Guardian Name",
  "Mobile Number",
  "Special Discount",
] as const;

/** One line per student per fee (Fees Assign Students 2.png). */
function StudentsTable({
  rows,
  title,
}: {
  rows: FeesAssignViewRow[];
  title: string;
}) {
  const head =
    "sticky top-0 h-11 border-l border-border bg-muted px-5 text-left font-medium whitespace-nowrap text-muted-foreground first:border-l-0";
  const cell = "border-l border-border px-5 py-2.5 first:border-l-0";
  return (
    <table className="w-full min-w-[960px] border-collapse text-sm">
      <caption className="sr-only">Students of {title}</caption>
      <thead>
        <tr className="border-b border-border">
          {HEADERS.map((header) => (
            <th key={header} scope="col" className={head}>
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td
              colSpan={HEADERS.length}
              className="py-8 text-center text-muted-foreground"
            >
              No Data Available
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.id} className="border-b border-border last:border-b-0">
              <td className={`${cell} whitespace-nowrap`}>{row.admissionNo}</td>
              <th scope="row" className={`${cell} text-left font-normal`}>
                {row.studentName}
              </th>
              <td className={`${cell} whitespace-nowrap`}>
                {row.classSection}
              </td>
              <td className={cell}>{row.feesType}</td>
              <td className={cell}>{row.guardianName}</td>
              <td className={`${cell} whitespace-nowrap`}>{row.mobile}</td>
              <td className={cell}>{SPECIAL_DISCOUNT}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
