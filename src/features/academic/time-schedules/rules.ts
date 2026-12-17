// BR-A5 Time Schedule: End Time is later than Start Time on the same day,
// and slots of one type don't overlap. Pure, so the form, the server action,
// the demo seed and the tests share them.
import { formatClockTime } from "@/lib/format";

/** The TimeScheduleType enum: Class slots for Class Routine, Exam for Exam Routine. */
export const TIME_SCHEDULE_TYPES = ["CLASS", "EXAM"] as const;
export type TimeScheduleTypeValue = (typeof TIME_SCHEDULE_TYPES)[number];

export const TYPE_LABEL: Record<TimeScheduleTypeValue, string> = {
  CLASS: "Class",
  EXAM: "Exam",
};

/** 24-hour "HH:MM": what a time input gives and the table stores. */
export const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const TIME_SCHEDULE_MESSAGES = {
  typeRequired: "Type is required",
  startRequired: "Start Time is required",
  endRequired: "End Time is required",
  // Only a request that didn't come from the form can get these two: the
  // time inputs give "HH:MM" or nothing.
  startInvalid: "Start Time must be a valid time",
  endInvalid: "End Time must be a valid time",
  endNotLater: "End Time must be later than Start Time",
  duplicate: "This time slot already exists",
  typeInUse:
    "This time slot is used in the class routine and can't change type.",
  typeInExamRoutine:
    "This time slot is used in the exam routine and can't change type.",
} as const;

const M = TIME_SCHEDULE_MESSAGES;

/** A slot as the rules see it; times are "HH:MM". */
export type Slot = {
  id: number;
  type: TimeScheduleTypeValue;
  startTime: string;
  endTime: string;
};

export type SlotTimes = Pick<Slot, "type" | "startTime" | "endTime">;

/** "HH:MM" → minutes after midnight. */
export function minutesOf(time: string): number {
  const [hours = "", minutes = ""] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}

/** Whether End Time is later than Start Time; a slot never crosses midnight. */
export function endsAfterStart(startTime: string, endTime: string): boolean {
  return minutesOf(endTime) > minutesOf(startTime);
}

/**
 * Whether two slots share a minute. Back-to-back slots don't: one that ends
 * at 10:30 and one that starts at 10:30 can both exist.
 */
export function slotsOverlap(
  a: Pick<Slot, "startTime" | "endTime">,
  b: Pick<Slot, "startTime" | "endTime">,
): boolean {
  return (
    minutesOf(a.startTime) < minutesOf(b.endTime) &&
    minutesOf(a.endTime) > minutesOf(b.startTime)
  );
}

/** "01:15 PM – 02:00 PM" */
export function slotTimesLabel(slot: Pick<Slot, "startTime" | "endTime">) {
  return `${formatClockTime(slot.startTime)} – ${formatClockTime(slot.endTime)}`;
}

/** "Class slot 01:15 PM – 02:00 PM": how buttons, dialogs and messages name a slot. */
export function slotName(slot: SlotTimes): string {
  return `${TYPE_LABEL[slot.type]} slot ${slotTimesLabel(slot)}`;
}

/** Class slots first, then Exam slots; each by start time, then end time. */
export function compareSlots(a: Slot, b: Slot): number {
  return (
    TIME_SCHEDULE_TYPES.indexOf(a.type) - TIME_SCHEDULE_TYPES.indexOf(b.type) ||
    minutesOf(a.startTime) - minutesOf(b.startTime) ||
    minutesOf(a.endTime) - minutesOf(b.endTime) ||
    a.id - b.id
  );
}

/**
 * Why `wanted` can't be saved beside the `saved` slots (BR-A5), or null.
 * Only slots of its own type count, inactive ones too (a slot switched back
 * on must still fit); the slot being edited (`editingId`) doesn't. An exact
 * copy is called that; otherwise the earliest slot it overlaps is named.
 */
export function slotClash(
  wanted: SlotTimes,
  saved: readonly Slot[],
  editingId?: number,
): string | null {
  const sameType = saved
    .filter((slot) => slot.type === wanted.type && slot.id !== editingId)
    .sort(compareSlots);
  const copy = sameType.some(
    (slot) =>
      slot.startTime === wanted.startTime && slot.endTime === wanted.endTime,
  );
  if (copy) return M.duplicate;
  const overlapped = sameType.find((slot) => slotsOverlap(wanted, slot));
  return overlapped ? `This overlaps the ${slotName(overlapped)}` : null;
}
