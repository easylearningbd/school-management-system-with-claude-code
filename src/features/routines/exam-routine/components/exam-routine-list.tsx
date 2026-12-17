"use client";

import { Eye, FileChartColumn } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import type { ListPage } from "@/lib/pagination";
import { classSectionName } from "../../class-routine/rules";
import {
  EXAM_ROUTINE_NOUNS,
  examRoutineEditPath,
  type RoutineEditorRole,
} from "../../entities";
import { deleteExamRoutine, getExamSheet } from "../actions";
import type { ExamRoutineRow, ExamSheet } from "../queries";
import { EXAM_ROUTINE_MESSAGES as M, examDateLabel } from "../rules";
import { ExamPapersTable, ExamSheetSummary, useExamPdf } from "./exam-sheet";

// A-16 / T-06 Exam Routine list (Exam Routine.png): SL, Class (Section),
// Type, Date, and Action: the eye opens the exam's papers (Exam Routine
// View.png), the PDF icon downloads the whole exam's PDF, the pencil opens
// the edit page and the trash deletes the date's routine with its papers.
// The same list for admins and teachers (OQ-3).

type ExamRoutineListProps = {
  role: RoutineEditorRole;
  list: ListPage<ExamRoutineRow>;
};

const pairName = (row: ExamRoutineRow) =>
  classSectionName(row.className, row.sectionName);

const rowName = (row: ExamRoutineRow) =>
  `${row.examTypeName} routine of ${pairName(row)} on ${examDateLabel(row.examDate)}`;

export function ExamRoutineList({ role, list }: ExamRoutineListProps) {
  const router = useRouter();
  const pdf = useExamPdf();
  const [viewing, setViewing] = useState<{
    title: string;
    sheet: ExamSheet | null;
  } | null>(null);
  // The row whose sheet is loading, for its buttons' spinner.
  const [loadingId, setLoadingId] = useState<number | null>(null);

  /** The exam of `row` (every date), or null with a toast. */
  async function loadSheet(row: ExamRoutineRow): Promise<ExamSheet | null> {
    try {
      const result = await getExamSheet({
        classId: row.classId,
        sectionId: row.sectionId,
        examTypeId: row.examTypeId,
      });
      if (result.ok && result.data) return result.data;
      toast.error(result.ok ? M.loadFailed : result.error);
      // Deleted meanwhile: the list is out of date.
      if (!result.ok && result.code === "NOT_FOUND") router.refresh();
    } catch {
      toast.error(M.loadFailed);
    }
    return null;
  }

  async function view(row: ExamRoutineRow): Promise<void> {
    setViewing({
      title: `${row.examTypeName} · ${row.className}`,
      sheet: null,
    });
    setLoadingId(row.id);
    const sheet = await loadSheet(row);
    setLoadingId(null);
    setViewing(
      sheet
        ? { title: `${sheet.examTypeName} · ${sheet.className}`, sheet }
        : null,
    );
  }

  async function download(row: ExamRoutineRow): Promise<void> {
    setLoadingId(row.id);
    const sheet = await loadSheet(row);
    if (sheet) await pdf.download(sheet);
    setLoadingId(null);
  }

  const columns: DataTableColumn<ExamRoutineRow>[] = [
    {
      key: "class",
      header: "Class (Section)",
      rowHeader: true,
      className: "w-[26%] wrap-anywhere",
      cell: (row) => (
        <span className="flex flex-col">
          <span>{row.className}</span>
          {/* Not drawn in a flex column; it keeps the two names apart for
              screen readers ("Three B"). */}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            {row.sectionName}
          </span>
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      className: "w-[26%] wrap-anywhere",
      cell: (row) => row.examTypeName,
    },
    {
      key: "date",
      header: "Date",
      className: "whitespace-nowrap",
      cell: (row) => examDateLabel(row.examDate),
    },
  ];

  const busy = loadingId !== null || pdf.busy;

  return (
    <>
      <RecordList
        nouns={EXAM_ROUTINE_NOUNS}
        list={list}
        columns={columns}
        serialLabel="SL"
        rowName={rowName}
        confirmTitle={(row) =>
          M.confirmDelete(
            row.examTypeName,
            pairName(row),
            examDateLabel(row.examDate),
          )
        }
        describe={() => M.deleteDetail}
        editHref={(row) => examRoutineEditPath(role, row.id)}
        remove={deleteExamRoutine}
        actionClassName="w-48"
        leadingActions={(row) => (
          <>
            <IconButton
              label={`View the ${row.examTypeName} routine of ${pairName(row)}`}
              icon={<Icon icon={Eye} size={16} />}
              disabled={busy}
              onClick={() => void view(row)}
            />
            <IconButton
              label={`Download the ${row.examTypeName} routine of ${pairName(row)} as PDF`}
              icon={<Icon icon={FileChartColumn} size={16} />}
              disabled={busy}
              aria-busy={loadingId === row.id || undefined}
              onClick={() => void download(row)}
            />
          </>
        )}
      />
      <Dialog
        open={viewing !== null}
        title="Exam Routine"
        description={viewing?.title}
        onClose={() => setViewing(null)}
        className="w-[1000px]"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              icon={<Icon icon={FileChartColumn} size={16} />}
              disabled={!viewing?.sheet}
              loading={pdf.busy}
              loadingText="Preparing…"
              onClick={() => {
                if (viewing?.sheet) void pdf.download(viewing.sheet);
              }}
            >
              Download PDF
            </Button>
            <Button variant="outline" onClick={() => setViewing(null)}>
              Close
            </Button>
          </div>
        }
      >
        <div className="flex max-h-[65vh] flex-col gap-5 overflow-y-auto border-t border-border p-6">
          {viewing?.sheet ? (
            <>
              <ExamSheetSummary sheet={viewing.sheet} />
              <ExamPapersTable sheet={viewing.sheet} />
            </>
          ) : (
            <p
              role="status"
              className="py-8 text-center text-sm text-muted-foreground"
            >
              Loading…
            </p>
          )}
        </div>
      </Dialog>
      {pdf.sheet}
    </>
  );
}
