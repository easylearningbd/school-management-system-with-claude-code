"use client";

import { SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import {
  type PageChange,
  TablePagination,
} from "@/components/shared/table-pagination";
import { Alert } from "@/components/ui/alert";
import { PhotoAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { FieldErrors } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { DEFAULT_PER_PAGE, pageCount } from "@/lib/pagination";
import { promoteStudents } from "../actions";
import type { PromoteListData, PromoteRow } from "../queries";
import {
  alreadyEnrolledNote,
  confirmTitle,
  firstPageWithError,
  PROMOTE_MESSAGES as M,
  PROMOTION_RESULT_INFO,
  promotedMessage,
  selectedLabel,
  studentOfRollField,
} from "../rules";
import {
  promoteFieldErrors,
  type PromoteSearch,
  type PromoteStudentsInput,
  promoteStudentsSchema,
} from "../schemas";

// The "Promote List" card (Promote Students 2.png): "Promote List ☐ Select
// All", then ☐, Admission No, Student Name (photo and name), Guardian Name,
// Mobile Number (the guardian's), Result (the Final Exam's: Pass, Fail or
// Pending) and Roll (the current roll, to change), then Promote. The whole
// list comes from the server and is paged here, so ticks and typed rolls
// survive a page change; Select All ticks the rows of every page. Promote
// checks the ticked rows with the action's own schema, asks to confirm and
// sends them all at once. A refused roll shows under its row, and the list
// opens the first page that has one.

const ROLL_MAX_LENGTH = 4;

type PromoteListProps = {
  /** The working session the page showed: the action refuses another. */
  sessionId: number;
  search: PromoteSearch;
  data: PromoteListData;
  /** NEXT: the next session's name ("2027"); null for SAME. */
  nextName: string | null;
  /** What the chosen session does, shown in the confirm dialog. */
  hint: string | null;
};

function rollInputId(studentId: number): string {
  return `promote-roll-${studentId}`;
}

export function PromoteList({
  sessionId,
  search,
  data,
  nextName,
  hint,
}: PromoteListProps) {
  const router = useRouter();
  const titleId = useId();
  const { rows } = data;
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set());
  const [rolls, setRolls] = useState<Record<number, string>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, String(row.rollNo)])),
  );
  const [rowErrors, setRowErrors] = useState<ReadonlyMap<number, string>>(
    () => new Map(),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [paging, setPaging] = useState<PageChange>({
    page: 1,
    perPage: DEFAULT_PER_PAGE,
  });
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  // A second click before React re-renders must not send twice.
  const sendingRef = useRef(false);
  const [focusId, setFocusId] = useState<number | null>(null);

  const pages = pageCount(rows.length, paging.perPage);
  const page = Math.min(paging.page, pages);
  const shown = rows.slice((page - 1) * paging.perPage, page * paging.perPage);
  const allTicked = rows.length > 0 && ticked.size === rows.length;

  // After refused rolls the list opens their page; then the first one gets
  // focus.
  useEffect(() => {
    if (focusId === null) return;
    document.getElementById(rollInputId(focusId))?.focus();
  }, [focusId, page]);

  function input(): PromoteStudentsInput {
    return {
      sessionId,
      ...search,
      rows: rows
        .filter((row) => ticked.has(row.id))
        .map((row) => ({ studentId: row.id, rollNo: rolls[row.id] ?? "" })),
    };
  }

  /** Each row's message under it; the rest above the list. */
  function showErrors(fieldErrors: FieldErrors, fallback: string): void {
    const next = new Map<number, string>();
    let other: string | null = null;
    for (const [field, message] of Object.entries(fieldErrors)) {
      if (!message) continue;
      const studentId = studentOfRollField(field);
      if (studentId !== null) next.set(studentId, message);
      else other ??= message;
    }
    setRowErrors(next);
    const ids = rows.map((row) => row.id);
    const firstPage = firstPageWithError(ids, next, paging.perPage);
    if (firstPage !== null) {
      setPaging((current) => ({ ...current, page: firstPage }));
      setFocusId(ids.find((id) => next.has(id)) ?? null);
    }
    setFormError(next.size === 0 ? (other ?? fallback) : other);
  }

  function askToConfirm(): void {
    setFormError(null);
    const parsed = promoteStudentsSchema.safeParse(input());
    if (!parsed.success) {
      showErrors(promoteFieldErrors(parsed.error), M.promoteFailed);
      return;
    }
    setRowErrors(new Map());
    setConfirming(true);
  }

  async function promote(): Promise<void> {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      const result = await promoteStudents(input());
      setConfirming(false);
      if (result.ok) {
        toast.success(
          promotedMessage(result.data?.count ?? ticked.size, data.toLabel),
        );
        setTicked(new Set());
        setRowErrors(new Map());
        // The promoted students leave the list (the page mounts it again).
        router.refresh();
        return;
      }
      showErrors(result.fieldErrors ?? {}, result.error);
      toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      setConfirming(false);
      toast.error(M.promoteFailed);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function setRoll(studentId: number, value: string): void {
    setRolls((current) => ({ ...current, [studentId]: value }));
    if (rowErrors.has(studentId)) {
      const next = new Map(rowErrors);
      next.delete(studentId);
      setRowErrors(next);
    }
  }

  const columns: DataTableColumn<PromoteRow>[] = [
    {
      key: "admissionNo",
      header: "Admission No",
      className: "whitespace-nowrap",
      cell: (row) => row.admissionNo,
    },
    {
      key: "name",
      header: "Student Name",
      rowHeader: true,
      className: "min-w-52",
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
      key: "guardian",
      header: "Guardian Name",
      className: "wrap-anywhere",
      cell: (row) => row.guardianName,
    },
    {
      key: "mobile",
      header: "Mobile Number",
      className: "whitespace-nowrap",
      cell: (row) => row.guardianPhone,
    },
    {
      key: "result",
      header: "Result",
      cell: (row) => {
        const info = PROMOTION_RESULT_INFO[row.result];
        return <Badge tone={info.tone}>{info.label}</Badge>;
      },
    },
    {
      key: "roll",
      header: "Roll",
      className: "w-56",
      cell: (row) => {
        const error = rowErrors.get(row.id);
        const errorId = `${rollInputId(row.id)}-error`;
        return (
          <div className="flex flex-col gap-1">
            <TextInput
              id={rollInputId(row.id)}
              value={rolls[row.id] ?? ""}
              onChange={(event) => setRoll(row.id, event.target.value)}
              inputMode="numeric"
              maxLength={ROLL_MAX_LENGTH}
              aria-label={`Roll of ${row.name}`}
              invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              disabled={sending}
            />
            {error ? (
              <p id={errorId} className="text-xs text-danger-text">
                {error}
              </p>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <Card aria-labelledby={titleId}>
      <CardHeader title="Promote List" titleId={titleId} />
      {data.skipped > 0 && nextName !== null ? (
        <div className="px-6 pt-4">
          <Alert
            tone="info"
            title={alreadyEnrolledNote(data.skipped, nextName)}
          />
        </div>
      ) : null}
      {formError ? (
        <div className="px-6 pt-4">
          <Alert tone="danger" title={formError} />
        </div>
      ) : null}
      {rows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-3">
          <span className="font-semibold text-heading">Promote List</span>
          <Checkbox
            label="Select All"
            checked={allTicked}
            disabled={sending}
            onChange={() =>
              setTicked(
                allTicked ? new Set() : new Set(rows.map((row) => row.id)),
              )
            }
          />
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {selectedLabel(ticked.size, rows.length)}
          </span>
        </div>
      ) : null}
      <div className="border-y border-border">
        <DataTable
          labelledBy={titleId}
          columns={columns}
          rows={shown}
          firstSerial={1}
          serialLabel={null}
          tableClassName="min-w-[1000px]"
          selection={{
            selected: ticked,
            onChange: setTicked,
            rowLabel: (row) => `Promote ${row.name}`,
            allLabel: "Select All",
            headerBox: false,
          }}
          footer={
            rows.length > 0 ? (
              <TablePagination
                page={page}
                perPage={paging.perPage}
                pageCount={pages}
                onChange={setPaging}
              />
            ) : null
          }
        />
      </div>
      {rows.length > 0 ? (
        <div className="flex justify-end px-6 py-5">
          <Button
            size="lg"
            icon={<Icon icon={SquareCheckBig} size={16} />}
            disabled={ticked.size === 0 || sending}
            onClick={askToConfirm}
          >
            Promote
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirming}
        kind="confirm"
        title={confirmTitle(
          ticked.size,
          data.fromLabel,
          data.toLabel,
          nextName,
        )}
        description={[hint ?? M.sameHint]}
        confirmLabel="Promote"
        busyLabel="Promoting…"
        busy={sending}
        onConfirm={() => void promote()}
        onClose={() => setConfirming(false)}
      />
    </Card>
  );
}
