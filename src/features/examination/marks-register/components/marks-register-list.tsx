"use client";

import { Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { ListPage } from "@/lib/pagination";
import { ExamAssignFilters } from "../../exam-assign/components/exam-assign-filters";
import {
  MARKS_REGISTER_NOUNS,
  marksRegisterEditPath,
  type MarksEditorRole,
} from "../../entities";
import {
  deleteMarksRegister,
  getMarksRegisterView,
  type MarksView,
} from "../actions";
import type { MarksRegisterFilterOptions, MarksRegisterRow } from "../queries";
import { MARKS_REGISTER_MESSAGES as M, registerLabel } from "../rules";

// The Marks Register table (Marks Register 2.png): SL, Exam Type, Class
// (Section), Subject and Action (eye: the View modal, pencil: Edit, trash:
// Delete), with the Exam Assign list's filters. The eye opens "Student &
// Mark" (Marks Register View.png): every student's total and marks.

const COLUMNS: DataTableColumn<MarksRegisterRow>[] = [
  {
    key: "examType",
    header: "Exam Type",
    className: "wrap-anywhere",
    cell: (row) => row.examTypeName,
  },
  {
    key: "class",
    header: "Class (Section)",
    className: "wrap-anywhere",
    cell: (row) => classSectionName(row.className, row.sectionName),
  },
  {
    key: "subject",
    header: "Subject",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.subjectName,
  },
];

const labelOf = (row: MarksRegisterRow) => registerLabel(row);

type MarksRegisterListProps = {
  role: MarksEditorRole;
  list: ListPage<MarksRegisterRow>;
  filterOptions: MarksRegisterFilterOptions;
};

export function MarksRegisterList({
  role,
  list,
  filterOptions,
}: MarksRegisterListProps) {
  const router = useRouter();
  const [viewing, setViewing] = useState<{
    title: string;
    view: MarksView | null;
  } | null>(null);

  async function view(row: MarksRegisterRow): Promise<void> {
    setViewing({ title: labelOf(row), view: null });
    try {
      const result = await getMarksRegisterView(row.id);
      if (result.ok && result.data) {
        setViewing({ title: result.data.title, view: result.data });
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

  return (
    <>
      <RecordList
        nouns={MARKS_REGISTER_NOUNS}
        list={list}
        columns={COLUMNS}
        serialLabel="SL"
        headerAction={
          <ExamAssignFilters
            options={filterOptions}
            searchLabel="Search marks registers"
          />
        }
        tableClassName="min-w-200"
        rowName={labelOf}
        confirmTitle={(row) => M.confirmDelete(labelOf(row))}
        describe={() => M.deleteDetail}
        editHref={(row) => marksRegisterEditPath(role, row.id)}
        remove={deleteMarksRegister}
        actionClassName="w-40"
        leadingActions={(row) => (
          <IconButton
            label={`View the marks of ${labelOf(row)}`}
            icon={<Icon icon={Eye} size={16} />}
            disabled={viewing !== null}
            onClick={() => void view(row)}
          />
        )}
      />
      <Dialog
        open={viewing !== null}
        title={M.viewTitle}
        description={viewing?.title}
        onClose={() => setViewing(null)}
        className="w-[1000px]"
        footer={
          <Button variant="outline" onClick={() => setViewing(null)}>
            Close
          </Button>
        }
      >
        <div className="max-h-[65vh] overflow-y-auto border-t border-border">
          {viewing?.view ? (
            <MarksViewTable view={viewing.view} />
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

/** Student Name, Total Mark ("77 / 100") and the marks, one line a part. */
function MarksViewTable({ view }: { view: MarksView }) {
  const head = "h-11 px-5 text-left font-medium text-muted-foreground";
  const cell = "px-5 py-2.5 align-top";
  return (
    <table className="w-full min-w-[640px] border-collapse text-sm">
      <caption className="sr-only">Marks of {view.title}</caption>
      <thead className="bg-muted/60">
        <tr className="border-b border-border">
          <th scope="col" className={head}>
            Student Name
          </th>
          <th scope="col" className={`${head} border-l border-border`}>
            Total Mark
          </th>
          <th scope="col" className={`${head} border-l border-border`}>
            Mark Distribution
          </th>
        </tr>
      </thead>
      <tbody>
        {view.rows.map((row) => (
          <tr
            key={row.studentId}
            className="border-b border-border last:border-b-0"
          >
            <th scope="row" className={`${cell} text-left font-normal`}>
              {row.name}
            </th>
            <td className={`${cell} border-l border-border whitespace-nowrap`}>
              {row.total}
            </td>
            <td className={`${cell} border-l border-border`}>
              {row.state === "absent" ? (
                <Badge tone="danger">{M.absent}</Badge>
              ) : row.state === "none" ? (
                <Badge tone="neutral">{M.notEntered}</Badge>
              ) : (
                <dl className="flex flex-col gap-1">
                  {row.parts.map((part) => (
                    <div
                      key={part.title}
                      className="flex justify-between gap-6"
                    >
                      <dt className="wrap-anywhere">{part.title}</dt>
                      <dd className="font-semibold whitespace-nowrap text-heading">
                        {part.mark}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
