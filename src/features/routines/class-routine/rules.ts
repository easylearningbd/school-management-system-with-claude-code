// Class Routine business rules (PRD §7.4 BR-R1-BR-R3, BR-G2, BR-G6; OQ-3,
// OQ-18, decided Dec 2026). Pure: the server actions read the facts from the
// database and these decide, so the tests need no database.
import { formatShortClockTime } from "@/lib/format";
import type { RecordStatusValue } from "@/lib/record";

// ---------------------------------------------------------------- Days

/** The Weekday enum: the school week runs Saturday → Friday (BR-G6). */
export const WEEKDAYS = [
  "SAT",
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
] as const;
export type WeekdayValue = (typeof WEEKDAYS)[number];

export const DAY_LABEL: Record<WeekdayValue, string> = {
  SAT: "Saturday",
  SUN: "Sunday",
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
};

// ---------------------------------------------------------------- Weeks
// The routine repeats every week; the calendar's dates are only shown. A
// calendar date is "YYYY-MM-DD" text, worked out in UTC so no time zone
// moves it. Which date is today comes from todayAtSchool() (format.ts).

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-12" → midnight UTC that day; null for anything that isn't a real date. */
function utcDate(value: string): Date | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  // "2026-02-30" rolls over into March: not a real date.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

function isoOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const date = utcDate(isoDate);
  if (!date) throw new Error(`not a calendar date: ${isoDate}`);
  date.setUTCDate(date.getUTCDate() + days);
  return isoOf(date);
}

/** Whether `value` is a real calendar date written "YYYY-MM-DD". */
export function isCalendarDate(value: string): boolean {
  return utcDate(value) !== null;
}

/** The Saturday that starts the week of a calendar date (BR-G6). */
export function weekStartOf(isoDate: string): string {
  const date = utcDate(isoDate);
  if (!date) throw new Error(`not a calendar date: ${isoDate}`);
  // getUTCDay(): Sunday 0 … Saturday 6. Days back to Saturday: Sat 0 … Fri 6.
  return addDays(isoDate, -((date.getUTCDay() + 1) % 7));
}

/**
 * The week the calendar shows (?week=): any real date stands for its
 * Saturday; a missing or invalid value means this week, `today` being the
 * school's date.
 */
export function weekFromParam(value: unknown, today: string): string {
  const chosen =
    typeof value === "string" && isCalendarDate(value) ? value : today;
  return weekStartOf(chosen);
}

/** The week `weeks` weeks before (negative) or after `weekStart`. */
export function addWeeks(weekStart: string, weeks: number): string {
  return addDays(weekStart, weeks * 7);
}

export type WeekDay = { day: WeekdayValue; date: string };

/** The seven days of a week, Saturday first, with their dates. */
export function daysOfWeek(weekStart: string): WeekDay[] {
  return WEEKDAYS.map((day, index) => ({
    day,
    date: addDays(weekStart, index),
  }));
}

/** "Dec 05": a day's date under its name in the calendar. */
export function dayDateLabel(isoDate: string): string {
  const [, month = "1", day = "1"] = isoDate.split("-");
  return `${MONTHS[Number(month) - 1]} ${day}`;
}

/** "Dec 12 2026 – Dec 18 2026": the week the calendar shows. */
export function weekRangeLabel(weekStart: string): string {
  const end = addDays(weekStart, 6);
  const label = (iso: string) => `${dayDateLabel(iso)} ${iso.slice(0, 4)}`;
  return `${label(weekStart)} – ${label(end)}`;
}

// ---------------------------------------------------------------- Slots

/** A Class slot's times, 24-hour "HH:MM" (A-12). */
export type SlotTimes = { startTime: string; endTime: string };

/** "09:00 - 09:59": a slot as the calendar's columns and the period form show it. */
export function slotLabel(slot: SlotTimes): string {
  return `${slot.startTime} - ${slot.endTime}`;
}

/** "09:00 – 09:59": a slot inside a sentence (messages, the delete question). */
export function slotText(slot: SlotTimes): string {
  return `${slot.startTime} – ${slot.endTime}`;
}

/** "9:00 AM - 9:59 AM": the printable routine's columns (BR-G6). */
export function slotLabel12(slot: SlotTimes): string {
  return `${formatShortClockTime(slot.startTime)} - ${formatShortClockTime(slot.endTime)}`;
}

/** By start time, then end time, then id: "HH:MM" text sorts as the clock does. */
export function compareSlots(
  a: SlotTimes & { id: number },
  b: SlotTimes & { id: number },
): number {
  return (
    a.startTime.localeCompare(b.startTime) ||
    a.endTime.localeCompare(b.endTime) ||
    a.id - b.id
  );
}

// ---------------------------------------------------------------- Names

/** "Three (B)": how messages name a class-section. */
export function classSectionName(className: string, sectionName: string) {
  return `${className} (${sectionName})`;
}

/** A name as a file name part: "Three" → "three", "Class 1 (Day)" → "class-1-day". */
export function fileNamePart(text: string): string {
  const part = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return part || "x";
}

/** The student's routine as a file: "class-routine-three-b.pdf" (S-03). */
export function routinePdfName(className: string, sectionName: string): string {
  return `class-routine-${fileNamePart(className)}-${fileNamePart(sectionName)}.pdf`;
}

// ---------------------------------------------------------------- Shift

/**
 * Whether a period shows under a shift (decided Dec 2026). The shift is an
 * optional label on a period: with no shift chosen every period shows; with
 * one, the periods of that shift and the periods with no shift. A student
 * sees the routine through their enrollment's shift the same way.
 */
export function shownForShift(
  periodShiftId: number | null,
  shiftId: number | null,
): boolean {
  return (
    shiftId === null || periodShiftId === null || periodShiftId === shiftId
  );
}

// ---------------------------------------------------------------- Rooms

export type RoomFact = {
  id: number;
  roomNo: string;
  status: RecordStatusValue;
};

// "2" before "10" before "101"; "R1" and "r1" alike.
const ROOM_ORDER = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

/** By Room No as people read it ("2", "10", "101"), then id. */
export function compareRooms(
  a: Pick<RoomFact, "id" | "roomNo">,
  b: Pick<RoomFact, "id" | "roomNo">,
): number {
  return ROOM_ORDER.compare(a.roomNo, b.roomNo) || a.id - b.id;
}

/**
 * The room an empty Room gets (decided Dec 2026): the first active room, by
 * Room No, that no other period uses at that day and slot; null when every
 * active room is busy.
 */
export function firstFreeRoom(
  rooms: readonly RoomFact[],
  busyRoomIds: ReadonlySet<number>,
): RoomFact | null {
  return (
    rooms
      .filter((room) => room.status === "ACTIVE" && !busyRoomIds.has(room.id))
      .sort(compareRooms)[0] ?? null
  );
}

// ---------------------------------------------------------------- Messages

export const CLASS_ROUTINE_MESSAGES = {
  classRequired: "Class is required",
  sectionRequired: "Section is required",
  dayRequired: "Day is required",
  timeRequired: "Time is required",
  subjectRequired: "Subject is required",
  rowsRequired: "Add at least one period",
  timeRepeated: "Each time can be used once",
  tooManyRows: "There are more periods than time slots",
  classGone: "The selected class is no longer available",
  sectionGone: "The selected section is no longer available",
  shiftGone: "The selected shift is no longer available",
  timeGone: "The selected time is no longer available",
  subjectGone: "The selected subject is no longer available",
  roomGone: "The selected room is no longer available",
  subjectNotAssigned: (classSection: string) =>
    `This subject is not in the Subject Assign of ${classSection}.`,
  noSubjectAssign: (classSection: string) =>
    `No subjects are assigned to ${classSection}. Add them in Subject Assign first.`,
  teacherInactive: (teacherName: string) =>
    `${teacherName} is inactive. Change the teacher in Subject Assign first.`,
  noFreeRoom: (day: WeekdayValue, slot: SlotTimes) =>
    `No free room on ${DAY_LABEL[day]} at ${slotText(slot)}. Choose a room or free one first.`,
  slotTaken: "This slot was just taken. Refresh and try again.",
  subjectInRoutine: (subjectName: string, classSection: string) =>
    `${subjectName} is in the class routine of ${classSection}. Remove those periods first.`,
  periodGone: "This period no longer exists",
  checkFields: "Check the highlighted fields.",
  saveFailed: "We couldn't save the period. Please try again.",
  moveFailed: "We couldn't move the period. Please try again.",
  deleteFailed: "We couldn't delete the period. Please try again.",
  saveDayFailed: "We couldn't save the class routine. Please try again.",
  added: "Period added successfully",
  updated: "Period updated successfully",
  moved: "Period moved successfully",
  deleted: "Period deleted successfully",
  dayAdded: (count: number) =>
    `Class routine saved: ${count} ${count === 1 ? "period" : "periods"} added`,
  confirmDelete: (subjectName: string, day: WeekdayValue, slot: SlotTimes) =>
    `Delete ${subjectName} on ${DAY_LABEL[day]} at ${slotText(slot)}?`,
  chooseClassSection: "Select Class And Section To View The Routine",
  noSlots: "No class time slots yet. Add them in Academic ▸ Time Schedule.",
  notEnrolled: "You are not enrolled in a class this session.",
  pdfFailed: "We couldn't make the PDF. Please try again.",
  hint: "Click an empty slot to add a class, open a card to edit, or drag a card to another slot",
  modalSubtitle: "Pick the subject and room for this period",
  autoRoomHint: "Leave empty to auto-assign a free room",
  noSubjectsHint: "No subjects are assigned to this class and section yet.",
} as const;

const M = CLASS_ROUTINE_MESSAGES;

// ---------------------------------------------------------------- Clashes

/** A saved period of the session on the day being written, with the names messages need. */
export type DayPeriod = {
  id: number;
  classId: number;
  sectionId: number;
  timeScheduleId: number;
  teacherId: string;
  classRoomId: number;
  className: string;
  sectionName: string;
  subjectName: string;
  teacherName: string;
  roomNo: string;
};

export type ClashKind = "class" | "teacher" | "room";
export type Clash = { kind: ClashKind; period: DayPeriod };

/** What a period wants at its day and slot: `classRoomId` null is auto-assign. */
export type WantedSlot = {
  classId: number;
  sectionId: number;
  timeScheduleId: number;
  teacherId: string;
  classRoomId: number | null;
};

/**
 * BR-R2: the saved period the wanted one clashes with at its day and slot,
 * or null. The class-section is checked first (it has one period per day
 * and slot, whatever the shift), then the teacher, then the room. The
 * period being edited or moved (`editingId`) doesn't count.
 */
export function findClash(
  wanted: WantedSlot,
  dayPeriods: readonly DayPeriod[],
  editingId?: number,
): Clash | null {
  const atSlot = dayPeriods.filter(
    (period) =>
      period.timeScheduleId === wanted.timeScheduleId &&
      period.id !== editingId,
  );
  const sameClass = atSlot.find(
    (period) =>
      period.classId === wanted.classId &&
      period.sectionId === wanted.sectionId,
  );
  if (sameClass) return { kind: "class", period: sameClass };
  const sameTeacher = atSlot.find(
    (period) => period.teacherId === wanted.teacherId,
  );
  if (sameTeacher) return { kind: "teacher", period: sameTeacher };
  const sameRoom =
    wanted.classRoomId === null
      ? undefined
      : atSlot.find((period) => period.classRoomId === wanted.classRoomId);
  return sameRoom ? { kind: "room", period: sameRoom } : null;
}

/** The message of a clash, naming what is already there. */
export function clashMessage(
  clash: Clash,
  day: WeekdayValue,
  slot: SlotTimes,
): string {
  const { period } = clash;
  const when = `${DAY_LABEL[day]} at ${slotText(slot)}`;
  const where = classSectionName(period.className, period.sectionName);
  switch (clash.kind) {
    case "class":
      return `${where} already has ${period.subjectName} on ${when}.`;
    case "teacher":
      return `${period.teacherName} already has a class on ${when} (${where}).`;
    case "room":
      return `Room ${period.roomNo} is already used on ${when} by ${where}.`;
  }
}

/** The unique indexes of class_routine, by the clash each one stops (BR-R2). */
export const CLASH_INDEX: Record<ClashKind, string> = {
  class: "uq_routine_class_slot",
  teacher: "uq_routine_teacher_slot",
  room: "uq_routine_room_slot",
};

/** The clash a unique index stands for; null for any other index. */
export function clashKindOfIndex(index: string | null): ClashKind | null {
  const kinds = Object.keys(CLASH_INDEX) as ClashKind[];
  return kinds.find((kind) => CLASH_INDEX[kind] === index) ?? null;
}

// ---------------------------------------------------------------- Checks

/** The fields a period's message can go under: the modal's and each Add page row's. */
export type PeriodField =
  | "classId"
  | "sectionId"
  | "shiftId"
  | "day"
  | "timeScheduleId"
  | "subjectId"
  | "teacherId"
  | "classRoomId";

/** Why a period can't be saved; `field` null for the save as a whole. */
export type PeriodProblem = { field: PeriodField | null; message: string };

/** Where each clash is shown: under the time, the teacher or the room. */
export const CLASH_FIELD: Record<ClashKind, PeriodField> = {
  class: "timeScheduleId",
  teacher: "teacherId",
  room: "classRoomId",
};

/**
 * A unique index refused the write (P2002) and a fresh look found no clash
 * to name: the slot was taken and freed again between the check and the
 * write. The message goes where that index's clash would.
 */
export function raceProblem(index: string | null): PeriodProblem {
  const kind = clashKindOfIndex(index);
  return {
    field: kind === null ? null : CLASH_FIELD[kind],
    message: M.slotTaken,
  };
}

/** One subject of the class-section's Subject Assign, and its teacher (OQ-18). */
export type AssignItemFact = {
  subjectId: number;
  subjectName: string;
  subjectStatus: RecordStatusValue;
  teacherId: string;
  teacherName: string;
  /** The teacher's staff row status; null for a teacher without one (seed). */
  staffStatus: RecordStatusValue | null;
};

export type SlotFact = SlotTimes & {
  id: number;
  type: "CLASS" | "EXAM";
  status: RecordStatusValue;
};

/** What the database says about a save, read in its transaction. */
export type RoutineFacts = {
  /** The class's name; null when there is no such class. */
  className: string | null;
  /** The section's name; null when there is no such section. */
  sectionName: string | null;
  /** The class is active and its Class Setup is active. */
  classOpen: boolean;
  /** The section is active and linked to the class in Class Setup (BR-A1). */
  sectionOpen: boolean;
  /** The chosen shift's status; null when it doesn't exist (or none is chosen). */
  shiftStatus: RecordStatusValue | null;
  /** The session's Subject Assign of the class-section; null when there is none. */
  assign: { status: RecordStatusValue; items: AssignItemFact[] } | null;
  /** Every time slot (a small table). */
  slots: SlotFact[];
  /** Every room (a small table). */
  rooms: RoomFact[];
  /** The session's periods on the day being written, every class-section. */
  dayPeriods: DayPeriod[];
};

/** What the periods of one save share: the class-section, its shift label and the day. */
export type PeriodGroup = {
  classId: number;
  sectionId: number;
  shiftId: number | null;
  day: WeekdayValue;
};

/** One period of a save: `classRoomId` null is auto-assign. */
export type PeriodRow = {
  timeScheduleId: number;
  subjectId: number;
  classRoomId: number | null;
};

/** The period being edited or moved, as saved: what it already uses may stay (BR-G2). */
export type SavedPeriod = {
  id: number;
  shiftId: number | null;
  timeScheduleId: number;
  subjectId: number;
  classRoomId: number;
};

/** What a period is saved with: its teacher (from Subject Assign) and its room. */
export type PeriodPlan = { teacherId: string; classRoomId: number };

export type PlanResult =
  { ok: true; plan: PeriodPlan } | { ok: false; problem: PeriodProblem };

function refuse(field: PeriodField | null, message: string): PlanResult {
  return { ok: false, problem: { field, message } };
}

/** The class-section's name for messages, as far as the facts know it. */
export function factsName(facts: RoutineFacts): string {
  return classSectionName(facts.className ?? "", facts.sectionName ?? "");
}

/**
 * Why every period of a save is refused, or null: the class and section
 * must be open in Class Setup (BR-A1), a chosen shift active (unless the
 * period already has it), and the session must have an active Subject
 * Assign with subjects for the class-section (BR-R3).
 */
export function groupProblem(
  group: PeriodGroup,
  facts: RoutineFacts,
  saved?: SavedPeriod,
): PeriodProblem | null {
  if (facts.className === null || !facts.classOpen) {
    return { field: "classId", message: M.classGone };
  }
  if (facts.sectionName === null || !facts.sectionOpen) {
    return { field: "sectionId", message: M.sectionGone };
  }
  if (group.shiftId !== null) {
    const kept = saved !== undefined && saved.shiftId === group.shiftId;
    const usable =
      facts.shiftStatus === "ACTIVE" || (kept && facts.shiftStatus !== null);
    if (!usable) return { field: "shiftId", message: M.shiftGone };
  }
  const { assign } = facts;
  if (!assign || assign.status !== "ACTIVE" || assign.items.length === 0) {
    return { field: null, message: M.noSubjectAssign(factsName(facts)) };
  }
  return null;
}

/**
 * Why one period can't be saved, or its teacher and room. In order: the
 * slot is an active Class slot (a saved one stays valid when it becomes
 * inactive); the subject is in the class-section's Subject Assign and its
 * teacher, the one the period gets (OQ-18), isn't inactive staff (BR-P6); a
 * chosen room is active (or the saved one); then the BR-R2 clashes. An
 * empty Room gets the first free active room.
 */
export function planPeriod(
  group: PeriodGroup,
  row: PeriodRow,
  facts: RoutineFacts,
  saved?: SavedPeriod,
): PlanResult {
  const slot = facts.slots.find((s) => s.id === row.timeScheduleId);
  const keptSlot = saved?.timeScheduleId === row.timeScheduleId;
  if (
    !slot ||
    slot.type !== "CLASS" ||
    (slot.status !== "ACTIVE" && !keptSlot)
  ) {
    return refuse("timeScheduleId", M.timeGone);
  }

  const item = facts.assign?.items.find((i) => i.subjectId === row.subjectId);
  if (!item) {
    return refuse("subjectId", M.subjectNotAssigned(factsName(facts)));
  }
  const keptSubject = saved?.subjectId === row.subjectId;
  if (item.subjectStatus !== "ACTIVE" && !keptSubject) {
    return refuse("subjectId", M.subjectGone);
  }
  if (item.staffStatus === "INACTIVE") {
    return refuse("teacherId", M.teacherInactive(item.teacherName));
  }

  if (row.classRoomId !== null) {
    const room = facts.rooms.find((r) => r.id === row.classRoomId);
    const keptRoom = saved?.classRoomId === row.classRoomId;
    if (!room || (room.status !== "ACTIVE" && !keptRoom)) {
      return refuse("classRoomId", M.roomGone);
    }
  }

  const clash = findClash(
    {
      classId: group.classId,
      sectionId: group.sectionId,
      timeScheduleId: row.timeScheduleId,
      teacherId: item.teacherId,
      classRoomId: row.classRoomId,
    },
    facts.dayPeriods,
    saved?.id,
  );
  if (clash) {
    return refuse(
      CLASH_FIELD[clash.kind],
      clashMessage(clash, group.day, slot),
    );
  }

  let classRoomId = row.classRoomId;
  if (classRoomId === null) {
    const busy = new Set(
      facts.dayPeriods
        .filter(
          (period) =>
            period.timeScheduleId === row.timeScheduleId &&
            period.id !== saved?.id,
        )
        .map((period) => period.classRoomId),
    );
    const free = firstFreeRoom(facts.rooms, busy);
    if (!free) return refuse("classRoomId", M.noFreeRoom(group.day, slot));
    classRoomId = free.id;
  }
  return { ok: true, plan: { teacherId: item.teacherId, classRoomId } };
}

/** groupProblem, then planPeriod: the whole check of one period. */
export function planOnePeriod(
  group: PeriodGroup,
  row: PeriodRow,
  facts: RoutineFacts,
  saved?: SavedPeriod,
): PlanResult {
  const problem = groupProblem(group, facts, saved);
  return problem
    ? { ok: false, problem }
    : planPeriod(group, row, facts, saved);
}

// ---------------------------------------------------------------- Subject Assign

/** A period of one class-section, as the Subject Assign guard sees it. */
export type AssignedPeriod = {
  day: WeekdayValue;
  timeScheduleId: number;
  subjectId: number;
  subjectName: string;
  teacherId: string;
};

/**
 * BR-R1: periods follow their class-section's Subject Assign, so an edit or
 * delete may not take away a subject that still has periods. Names the first
 * such subject, by name ("Chemistry is in the class routine of Three (B).
 * …"); null when the edit leaves no period behind. `keptSubjectIds` is empty
 * for a delete, or an edit that moves the assign to another class-section.
 */
export function periodsLeftBehind(
  periods: readonly AssignedPeriod[],
  keptSubjectIds: readonly number[],
  classSection: string,
): string | null {
  const [first] = periods
    .filter((period) => !keptSubjectIds.includes(period.subjectId))
    .map((period) => period.subjectName)
    .sort((a, b) => a.localeCompare(b));
  return first === undefined ? null : M.subjectInRoutine(first, classSection);
}

/** One subject row of a Subject Assign, as the form saves it. */
export type AssignedTeacher = { subjectId: number; teacherId: string };

/**
 * OQ-18: a subject's periods follow its Subject Assign teacher. The rows
 * whose teacher differs from the one their periods have: those periods get
 * the row's teacher, in the same transaction as the assign.
 */
export function teacherMoves(
  periods: readonly AssignedPeriod[],
  rows: readonly AssignedTeacher[],
): AssignedTeacher[] {
  return rows.filter((row) =>
    periods.some(
      (period) =>
        period.subjectId === row.subjectId &&
        period.teacherId !== row.teacherId,
    ),
  );
}

/** A period the new teacher already has, with what the clash message needs. */
export type TeacherPeriod = DayPeriod & { day: WeekdayValue; slot: SlotTimes };

/**
 * BR-R2 for a teacher change: the new teacher must be free at every period
 * of the subject. The first busy period, in the order of `periods`, gives
 * the teacher clash message; null when every new teacher is free. A period
 * of the same class-section can't be in the way: it has one period per day
 * and slot.
 */
export function teacherMoveClash(
  periods: readonly AssignedPeriod[],
  moves: readonly AssignedTeacher[],
  busy: readonly TeacherPeriod[],
): { subjectId: number; message: string } | null {
  for (const move of moves) {
    for (const period of periods) {
      if (period.subjectId !== move.subjectId) continue;
      const other = busy.find(
        (taken) =>
          taken.teacherId === move.teacherId &&
          taken.day === period.day &&
          taken.timeScheduleId === period.timeScheduleId,
      );
      if (other) {
        return {
          subjectId: move.subjectId,
          message: clashMessage(
            { kind: "teacher", period: other },
            other.day,
            other.slot,
          ),
        };
      }
    }
  }
  return null;
}
