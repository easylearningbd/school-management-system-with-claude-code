"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { GripVertical, LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { movePeriod } from "../actions";
import {
  cellKey,
  legendSubjects,
  parseCellKey,
  periodsByCell,
  subjectColor,
} from "../calendar";
import type {
  ClassRoutineCalendar,
  RoutinePeriod,
  RoutineSlot,
} from "../queries";
import {
  CLASS_ROUTINE_MESSAGES as M,
  DAY_LABEL,
  dayDateLabel,
  daysOfWeek,
  WEEKDAYS,
  type WeekdayValue,
} from "../rules";
import { PeriodDialog, type PeriodTarget } from "./period-dialog";

// The weekly timetable (T-04, A-14): rows Saturday → Friday with the week's
// dates, columns the Class slots. An empty cell's "+" adds a period, a card
// opens to edit or delete it, and its handle moves it: drag it (pointer or
// keyboard: Space or Enter to lift, arrows, Space or Enter to drop, Escape
// to cancel), or click the handle and then "Move here" (no dragging needed,
// PRD §8.3). A card moves only once the server says yes; otherwise it stays
// and a toast says why.

type RoutineCalendarProps = {
  classId: number;
  sectionId: number;
  shiftId: number | null;
  /** "Three (B)", for the table's caption. */
  classSection: string;
  week: string;
  /** Today at the school, "YYYY-MM-DD". */
  today: string;
  data: ClassRoutineCalendar;
};

type DialogState = { target: PeriodTarget; open: boolean; key: number };

const PERIOD_PREFIX = "period:";

function slotOf(slots: readonly RoutineSlot[], id: number) {
  return slots.find((slot) => slot.id === id);
}

export function RoutineCalendar({
  classId,
  sectionId,
  shiftId,
  classSection,
  week,
  today,
  data,
}: RoutineCalendarProps) {
  const router = useRouter();
  const { slots } = data;
  const days = daysOfWeek(week);

  // The server's periods, moved here as soon as a move is accepted; a new
  // render from the server replaces them.
  const [shown, setShown] = useState({
    source: data.periods,
    periods: data.periods,
  });
  if (shown.source !== data.periods) {
    setShown({ source: data.periods, periods: data.periods });
  }
  const periods = shown.periods;
  const cells = periodsByCell(periods);

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dragging, setDragging] = useState<RoutinePeriod | null>(null);
  const [moving, setMoving] = useState<RoutinePeriod | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);

  const slotIds = useMemo(() => slots.map((slot) => slot.id), [slots]);
  const cellText = (key: UniqueIdentifier): string => {
    const cell = parseCellKey(String(key));
    const slot = cell && slotOf(slots, cell.timeScheduleId);
    return cell && slot ? `${DAY_LABEL[cell.day]} ${slot.label}` : "";
  };
  const periodOf = (id: UniqueIdentifier): RoutinePeriod | undefined =>
    periods.find((period) => `${PERIOD_PREFIX}${period.id}` === String(id));
  const placeOf = (period: RoutinePeriod) =>
    cellText(cellKey(period.day, period.timeScheduleId));

  // Esc leaves "choose a slot" mode.
  useEffect(() => {
    if (!moving) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoving(null);
    };
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [moving]);

  const coordinateGetter = useMemo(() => gridCoordinates(slotIds), [slotIds]);
  const sensors = useSensors(
    // A few pixels first, so a click on the handle stays a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const period = periodOf(active.id);
      return period
        ? `Picked up ${period.subjectName} on ${placeOf(period)}.`
        : undefined;
    },
    onDragOver: ({ active, over }) => {
      const period = periodOf(active.id);
      if (!period) return undefined;
      return over
        ? `${period.subjectName} is over ${cellText(over.id)}.`
        : `${period.subjectName} is not over a slot.`;
    },
    onDragEnd: ({ active, over }) => {
      const period = periodOf(active.id);
      if (!period) return undefined;
      return over
        ? `${period.subjectName} dropped on ${cellText(over.id)}.`
        : `${period.subjectName} dropped outside the routine. It stays on ${placeOf(period)}.`;
    },
    onDragCancel: ({ active }) => {
      const period = periodOf(active.id);
      return period
        ? `Moving cancelled. ${period.subjectName} stays on ${placeOf(period)}.`
        : undefined;
    },
  };

  function openDialog(target: PeriodTarget): void {
    setMoving(null);
    setDialog((current) => ({
      target,
      open: true,
      key: (current?.key ?? 0) + 1,
    }));
  }

  function closeDialog(): void {
    setDialog((current) => (current ? { ...current, open: false } : null));
  }

  async function move(
    period: RoutinePeriod,
    day: WeekdayValue,
    timeScheduleId: number,
  ): Promise<void> {
    setMoving(null);
    if (period.day === day && period.timeScheduleId === timeScheduleId) return;
    setPendingId(period.id);
    try {
      const result = await movePeriod(period.id, { day, timeScheduleId });
      if (result.ok) {
        setShown((current) => ({
          ...current,
          periods: current.periods.map((p) =>
            p.id === period.id ? { ...p, day, timeScheduleId } : p,
          ),
        }));
        toast.success(M.moved);
        router.refresh();
      } else {
        toast.error(result.error);
        if (result.code === "NOT_FOUND") router.refresh();
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.moveFailed);
    } finally {
      setPendingId(null);
    }
  }

  function onDragStart(event: DragStartEvent): void {
    setMoving(null);
    setDragging(periodOf(event.active.id) ?? null);
  }

  function onDragEnd(event: DragEndEvent): void {
    setDragging(null);
    const period = periodOf(event.active.id);
    const cell = event.over ? parseCellKey(String(event.over.id)) : null;
    if (period && cell) void move(period, cell.day, cell.timeScheduleId);
  }

  const legend = legendSubjects(periods, slotIds);

  return (
    <>
      {moving ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 border-b border-border bg-info-bg px-6 py-3 text-sm text-info-text"
        >
          <p className="min-w-0 flex-1">
            Moving <strong>{moving.subjectName}</strong> ({placeOf(moving)}).
            Choose an empty slot, or press Esc.
          </p>
          <Button variant="outline" size="sm" onClick={() => setMoving(null)}>
            Cancel
          </Button>
        </div>
      ) : null}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "To move a period, press Space or Enter on its move button, use the arrow keys to choose another slot, then press Space or Enter to drop it, or Escape to cancel. You can also click the move button and then Move here.",
          },
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="overflow-x-auto px-6 pt-4 pb-2">
          <table className="w-full min-w-max border-separate border-spacing-1.5">
            <caption className="sr-only">
              Class routine of {classSection}, week of {dayDateLabel(week)}{" "}
              {week.slice(0, 4)}
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-32 bg-card px-2 py-2 text-left text-xs font-medium text-muted-foreground"
                >
                  Day
                </th>
                {slots.map((slot) => (
                  <th
                    key={slot.id}
                    scope="col"
                    className="min-w-40 px-2 py-2 text-left text-sm font-semibold text-heading tabular-nums"
                  >
                    {slot.label}
                    {slot.active ? null : (
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        (inactive)
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map(({ day, date }) => {
                const isToday = date === today;
                return (
                  <tr key={day}>
                    <th
                      scope="row"
                      aria-current={isToday ? "date" : undefined}
                      className={cn(
                        "sticky left-0 z-10 rounded-lg px-2 py-2 text-left align-top",
                        isToday ? "bg-primary-soft" : "bg-card",
                      )}
                    >
                      <span className="block text-sm font-semibold text-heading">
                        {DAY_LABEL[day]}
                      </span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {dayDateLabel(date)}
                      </span>
                      {isToday ? (
                        <span className="mt-1 inline-block rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                          Today
                        </span>
                      ) : null}
                    </th>
                    {slots.map((slot) => {
                      const key = cellKey(day, slot.id);
                      const period = cells.get(key);
                      return (
                        <td key={slot.id} className="h-24 p-0 align-top">
                          <Cell id={key} today={isToday}>
                            {period ? (
                              <PeriodCard
                                period={period}
                                place={`${DAY_LABEL[day]} ${slot.label}`}
                                dragging={dragging?.id === period.id}
                                chosen={moving?.id === period.id}
                                pending={pendingId === period.id}
                                disabled={pendingId !== null}
                                onEdit={() => openDialog({ day, slot, period })}
                                onChooseMove={() =>
                                  setMoving((current) =>
                                    current?.id === period.id ? null : period,
                                  )
                                }
                              />
                            ) : moving ? (
                              <EmptyButton
                                label={`Move ${moving.subjectName} to ${DAY_LABEL[day]} ${slot.label}`}
                                onClick={() => void move(moving, day, slot.id)}
                              >
                                Move here
                              </EmptyButton>
                            ) : (
                              <EmptyButton
                                label={`Add a period, ${DAY_LABEL[day]} ${slot.label}`}
                                onClick={() =>
                                  openDialog({ day, slot, period: null })
                                }
                              >
                                <Icon icon={Plus} size={16} />
                              </EmptyButton>
                            )}
                          </Cell>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging ? (
            <div
              className={cn(
                "flex w-40 flex-col gap-0.5 rounded-lg border p-2 shadow-lg",
                subjectColor(dragging.subjectId).card,
              )}
            >
              <CardFace period={dragging} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <div className="flex flex-col gap-3 border-t border-border px-6 py-4">
        {legend.length > 0 ? (
          <ul
            aria-label="Subjects"
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {legend.map((subject) => (
              <li
                key={subject.id}
                className="flex items-center gap-1.5 text-sm text-foreground"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2.5 flex-none rounded-full",
                    subjectColor(subject.id).dot,
                  )}
                />
                {subject.name}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Icon icon={GripVertical} size={16} />
          {M.hint}
        </p>
      </div>
      {dialog ? (
        <PeriodDialog
          key={dialog.key}
          open={dialog.open}
          target={dialog.target}
          classId={classId}
          sectionId={sectionId}
          shiftId={shiftId}
          subjects={data.subjects}
          rooms={data.rooms}
          busy={data.busy}
          onClose={closeDialog}
          onDone={(message) => {
            toast.success(message);
            closeDialog();
            router.refresh();
          }}
          onGone={(message) => {
            toast.error(message);
            closeDialog();
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/** A pointer lands on the cell under it; the keyboard on the nearest one. */
const collisionDetection: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);

/**
 * Arrow keys step the lifted card one cell at a time: left and right
 * through the slots, up and down through the days.
 */
function gridCoordinates(slotIds: readonly number[]): KeyboardCoordinateGetter {
  return (event, { context }) => {
    const { active, over, collisionRect, droppableRects } = context;
    if (!active || !collisionRect) return undefined;
    const start: unknown = active.data.current?.["cell"];
    const origin = typeof start === "string" ? start : "";
    const from = parseCellKey(String(over?.id ?? origin));
    if (!from) return undefined;
    let dayIndex = WEEKDAYS.indexOf(from.day);
    let slotIndex = slotIds.indexOf(from.timeScheduleId);
    switch (event.code) {
      case "ArrowRight":
        slotIndex += 1;
        break;
      case "ArrowLeft":
        slotIndex -= 1;
        break;
      case "ArrowDown":
        dayIndex += 1;
        break;
      case "ArrowUp":
        dayIndex -= 1;
        break;
      default:
        return undefined;
    }
    const day = WEEKDAYS[dayIndex];
    const slotId = slotIds[slotIndex];
    if (day === undefined || slotId === undefined) return undefined;
    const rect = droppableRects.get(cellKey(day, slotId));
    if (!rect) return undefined;
    // Centre the card on the cell.
    return {
      x: rect.left + (rect.width - collisionRect.width) / 2,
      y: rect.top + (rect.height - collisionRect.height) / 2,
    };
  };
}

function Cell({
  id,
  today,
  children,
}: {
  id: string;
  today: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "h-full min-h-24 rounded-lg",
        today && "bg-primary-soft/60",
        isOver && "outline-2 outline-offset-1 outline-primary",
      )}
    >
      {children}
    </div>
  );
}

function EmptyButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-full min-h-24 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-muted-foreground/50 bg-card text-sm font-medium text-link transition-colors duration-150 ease-out hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
    >
      {children}
    </button>
  );
}

function CardFace({ period }: { period: RoutinePeriod }) {
  return (
    <>
      <span className="flex items-center gap-1.5 pr-5 text-sm font-semibold text-heading">
        <span
          aria-hidden="true"
          className={cn(
            "size-2 flex-none rounded-full",
            subjectColor(period.subjectId).dot,
          )}
        />
        {period.subjectName}
      </span>
      <span className="text-xs text-foreground">{period.teacherName}</span>
      <span className="text-xs text-foreground">Room No: {period.roomNo}</span>
    </>
  );
}

type PeriodCardProps = {
  period: RoutinePeriod;
  /** "Sunday 09:00 - 09:59", for the buttons' names. */
  place: string;
  dragging: boolean;
  chosen: boolean;
  pending: boolean;
  disabled: boolean;
  onEdit: () => void;
  onChooseMove: () => void;
};

function PeriodCard({
  period,
  place,
  dragging,
  chosen,
  pending,
  disabled,
  onEdit,
  onChooseMove,
}: PeriodCardProps) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes } =
    useDraggable({
      id: `${PERIOD_PREFIX}${period.id}`,
      data: { cell: cellKey(period.day, period.timeScheduleId) },
      disabled,
    });
  return (
    <div
      ref={setNodeRef}
      aria-busy={pending || undefined}
      className={cn(
        "relative flex h-full min-h-24 flex-col rounded-lg border",
        subjectColor(period.subjectId).card,
        dragging && "opacity-40",
        pending && "opacity-60",
        chosen && "outline-2 outline-offset-1 outline-primary",
      )}
    >
      <button
        type="button"
        onClick={onEdit}
        disabled={pending}
        className="flex h-full cursor-pointer flex-col items-start gap-0.5 rounded-lg p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="sr-only">Edit </span>
        <CardFace period={period} />
      </button>
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move ${period.subjectName}, ${place}`}
        aria-pressed={chosen}
        title="Move"
        // A keyboard press (detail 0) lifts the card through dnd-kit; a
        // pointer click chooses it for "Move here".
        onClick={(event) => {
          if (event.detail > 0) onChooseMove();
        }}
        className="absolute top-1.5 right-1 inline-flex size-6 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:text-heading focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing"
      >
        {pending ? (
          <LoaderCircle
            aria-hidden="true"
            strokeWidth={1.75}
            className="size-4 animate-spin"
          />
        ) : (
          <Icon icon={GripVertical} size={16} />
        )}
      </button>
    </div>
  );
}
