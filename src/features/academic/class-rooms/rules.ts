// BR-A6 Class Room: Room No is unique (ignoring case), and Capacity is a
// whole number from 1 to 1000. Pure, so the form, the server action and the
// tests share them.

/** The room_no column's size (VARCHAR(20)). */
export const ROOM_NO_MAX_LENGTH = 20;

export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = 1000;

export const CLASS_ROOM_MESSAGES = {
  roomNoRequired: "Room No is required",
  roomNoTooLong: `Room No must be ${ROOM_NO_MAX_LENGTH} characters or less`,
  duplicateRoomNo: "A class room with this Room No already exists",
  capacityRequired: "Capacity is required",
  capacityWhole: "Capacity must be a whole number",
  capacityRange: `Capacity must be between ${CAPACITY_MIN} and ${CAPACITY_MAX}`,
} as const;

const M = CLASS_ROOM_MESSAGES;

/**
 * The capacity typed in the field (or a number, when the server checks the
 * parsed values again): a whole number from 1 to 1000, or the message that
 * says what is wrong. "1.5", "abc" and "1e3" are not whole numbers; "0" and
 * "-5" are, but out of range.
 */
export function readCapacity(
  value: string | number,
): { ok: true; capacity: number } | { ok: false; message: string } {
  let capacity: number;
  if (typeof value === "number") {
    if (!Number.isInteger(value))
      return { ok: false, message: M.capacityWhole };
    capacity = value;
  } else {
    const text = value.trim();
    if (text === "") return { ok: false, message: M.capacityRequired };
    if (!/^-?\d+$/.test(text)) return { ok: false, message: M.capacityWhole };
    capacity = Number(text);
  }
  if (capacity < CAPACITY_MIN || capacity > CAPACITY_MAX) {
    return { ok: false, message: M.capacityRange };
  }
  return { ok: true, capacity };
}
