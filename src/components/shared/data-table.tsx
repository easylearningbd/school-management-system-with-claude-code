"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { CheckboxMark } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

// The list table of every list page (PRD §4.1; Class.png for the look:
// muted header, ruled columns; DataTable spec for states). The server sends
// one page of rows; this draws them with a running serial number (Sr No),
// optional row checkboxes, a highlighted row and the empty state.

export type DataTableColumn<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** This column's header and body cell classes: width, alignment. */
  className?: string;
  /** The column that names the row, read out with each cell (th scope=row). */
  rowHeader?: boolean;
};

/**
 * A row's id: a record id, or a user id where the rows are accounts (the
 * Staff list lists teacher users, A-47).
 */
export type RowId = number | string;

export type RowSelection<Row extends { id: RowId }> = {
  selected: ReadonlySet<Row["id"]>;
  onChange: (next: ReadonlySet<Row["id"]>) => void;
  /** A row checkbox's label, e.g. "Select One". */
  rowLabel: (row: Row) => string;
  /** The header checkbox's label, e.g. "Select all classes on this page". */
  allLabel: string;
  /** Text shown before the header checkbox ("All", Fees Assign Add 2.png). */
  allText?: string;
  /**
   * Which rows can be ticked (Fees Collect: the unpaid fees); the others
   * have no checkbox, and select-all leaves them out. All rows by default.
   */
  isSelectable?: (row: Row) => boolean;
  /**
   * false: no select-all in the header (Promote Students 2.png: its Select
   * All sits above the table and ticks the rows of every page).
   */
  headerBox?: boolean;
};

type DataTableProps<Row extends { id: RowId }> = {
  /** The id of the heading that names the table (the card title). */
  labelledBy: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  /** Sr No of the first row: numbering runs on across pages. */
  firstSerial: number;
  /**
   * The serial column's header: "Sr No", or "SL" (Student Category 2.png);
   * null for a table without one (a student's Result tab).
   */
  serialLabel?: string | null;
  /** Row checkboxes and a select-all for this page. Leave out for none. */
  selection?: RowSelection<Row>;
  /** A row to highlight, e.g. the one open in the edit form. */
  highlightedId?: Row["id"] | null;
  /** Under the table, e.g. the pagination. */
  footer?: ReactNode;
  /** Rows of the table's own foot (<tfoot>), e.g. a Total row. */
  foot?: ReactNode;
  /** The empty state's words, when "No Data Available" isn't the right ones. */
  empty?: { title: string; message?: string };
  /**
   * Extra table classes, e.g. a wider min-w-* for a list with many columns:
   * below it the table scrolls sideways instead of squeezing its columns.
   */
  tableClassName?: string;
  /** Narrower cell padding, for a table with very many columns (Fees Collect). */
  dense?: boolean;
};

const CELL = "border-r border-border px-4 last:border-r-0";
const HEAD = "h-11 font-medium whitespace-nowrap text-muted-foreground";
const BODY = "py-2.5";

export function DataTable<Row extends { id: RowId }>({
  labelledBy,
  columns,
  rows,
  firstSerial,
  serialLabel = "Sr No",
  selection,
  highlightedId = null,
  footer,
  foot,
  empty,
  tableClassName,
  dense = false,
}: DataTableProps<Row>) {
  const cell = dense ? cn(CELL, "px-3") : CELL;
  const selectable = selection
    ? rows.filter((row) => selection.isSelectable?.(row) ?? true)
    : [];
  const ticked = selection
    ? selectable.filter((row) => selection.selected.has(row.id)).length
    : 0;
  const allTicked = selectable.length > 0 && ticked === selectable.length;

  // Select-all works on this page only: rows on other pages are not loaded.
  function toggleAll(): void {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const row of selectable) {
      if (allTicked) next.delete(row.id);
      else next.add(row.id);
    }
    selection.onChange(next);
  }

  function toggleRow(id: Row["id"]): void {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  }

  const allBox =
    selection && selection.headerBox !== false ? (
      <TableCheckbox
        label={selection.allLabel}
        checked={allTicked}
        indeterminate={ticked > 0 && !allTicked}
        disabled={selectable.length === 0}
        onChange={toggleAll}
      />
    ) : null;

  return (
    <>
      <div className="overflow-x-auto">
        <table
          aria-labelledby={labelledBy}
          className={cn(
            "w-full min-w-[560px] border-collapse text-left text-sm",
            tableClassName,
          )}
        >
          <thead>
            <tr className="border-b border-border bg-muted">
              {selection ? (
                <th
                  scope="col"
                  className={cn(
                    cell,
                    HEAD,
                    selection.allText ? "w-20 px-3" : "w-14 px-2",
                  )}
                >
                  {allBox === null ? (
                    <span className="sr-only">Select</span>
                  ) : selection.allText ? (
                    <span className="flex items-center gap-0.5">
                      <span aria-hidden="true">{selection.allText}</span>
                      {allBox}
                    </span>
                  ) : (
                    allBox
                  )}
                </th>
              ) : null}
              {serialLabel === null ? null : (
                <th scope="col" className={cn(cell, HEAD, "w-24")}>
                  {serialLabel}
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(cell, HEAD, column.className)}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const isTicked = selection?.selected.has(row.id) ?? false;
              const highlighted = row.id === highlightedId;
              return (
                <tr
                  key={row.id}
                  aria-current={highlighted ? "true" : undefined}
                  className={cn(
                    "border-b border-border last:border-b-0",
                    isTicked || highlighted
                      ? "bg-primary-soft"
                      : "hover:bg-muted/60",
                  )}
                >
                  {selection ? (
                    <td className={cn(cell, "w-14 px-2 py-0.5")}>
                      {(selection.isSelectable?.(row) ?? true) ? (
                        <TableCheckbox
                          label={selection.rowLabel(row)}
                          checked={isTicked}
                          onChange={() => toggleRow(row.id)}
                        />
                      ) : null}
                    </td>
                  ) : null}
                  {serialLabel === null ? null : (
                    <td
                      className={cn(
                        cell,
                        BODY,
                        "tabular-nums",
                        highlighted
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {firstSerial + index}
                    </td>
                  )}
                  {columns.map((column) =>
                    column.rowHeader ? (
                      <th
                        key={column.key}
                        scope="row"
                        className={cn(
                          cell,
                          BODY,
                          "font-medium text-heading",
                          column.className,
                        )}
                      >
                        {column.cell(row)}
                      </th>
                    ) : (
                      <td
                        key={column.key}
                        className={cn(cell, BODY, column.className)}
                      >
                        {column.cell(row)}
                      </td>
                    ),
                  )}
                </tr>
              );
            })}
          </tbody>
          {foot && rows.length > 0 ? (
            <tfoot className="border-t border-border">{foot}</tfoot>
          ) : null}
        </table>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={empty?.title} message={empty?.message} />
      ) : null}
      {footer}
    </>
  );
}

type TableCheckboxProps = {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: () => void;
};

// A native checkbox over an 18px box (Choice controls spec), with a 40px
// target. The box is drawn in the primary colour, as Class.png draws it.
function TableCheckbox({
  label,
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
}: TableCheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  // "Some rows ticked" exists only as a DOM property, not an attribute.
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label
      className={cn(
        "group relative flex size-10 items-center justify-center",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
    >
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="absolute m-0 size-[18px] cursor-[inherit] opacity-0"
      />
      <CheckboxMark />
    </label>
  );
}
