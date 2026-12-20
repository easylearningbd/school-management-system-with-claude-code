// Display formats shared by every screen. Dates follow BR-G6 ("05 Dec 2026")
// and are read in the school's time zone, not the server's or the browser's.

// Amounts of money are shown with money.ts's formatMoney ("1,200.00"); it is
// re-exported here so a list finds every display format in one place.
export { formatMoney } from "./money";

// TODO(OQ-32): read the time zone from school settings once they exist.
export const SCHOOL_TIME_ZONE = "Asia/Dhaka";

// Our own names, because Intl's English month abbreviations vary by locale
// and ICU version ("Sep" or "Sept").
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
/** "January" … "December": the long dates and the attendance months. */
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number;
  weekday: number; // 0 = Sunday
  hour: number; // 0-23
  minute: number;
};

const zoned = new Intl.DateTimeFormat("en-US", {
  timeZone: SCHOOL_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
  weekday: "short",
});
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function zonedParts(date: Date): ZonedParts {
  const parts = zoned.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: SHORT_WEEKDAYS.indexOf(get("weekday")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function dayMonthYear({ day, month, year }: ZonedParts): string {
  return `${String(day).padStart(2, "0")} ${MONTHS[month - 1]} ${year}`;
}

/** "05 Dec 2026" */
export function formatDate(date: Date): string {
  return dayMonthYear(zonedParts(date));
}

/** "Thursday, 10 Dec 2026" */
export function formatLongDate(date: Date): string {
  const parts = zonedParts(date);
  return `${WEEKDAYS[parts.weekday]}, ${dayMonthYear(parts)}`;
}

/** "Thu, 10 Dec 2026": the long date where the screens are narrow. */
export function formatWeekdayDate(date: Date): string {
  const parts = zonedParts(date);
  return `${SHORT_WEEKDAYS[parts.weekday]}, ${dayMonthYear(parts)}`;
}

/** "Good morning" before noon, "Good afternoon" until 17:00, then "Good evening". */
export function greetingFor(date: Date): string {
  const { hour } = zonedParts(date);
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * The first letters of the first two words: "Kamal Hossain" → "KH",
 * "Nusrat Jahan Mim" → "NJ"; a single word gives one letter.
 */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

// Calendar dates (a DATE column such as a date of birth) have no time of day.
// Prisma reads them as midnight UTC, so they are read in UTC, never shifted
// into a time zone.

/** A calendar date: "07 Sep 2022". */
export function formatCalendarDate(date: Date): string {
  return dayMonthYear({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
    hour: 0,
    minute: 0,
  });
}

/**
 * A calendar date in full, as a student's attendance lists the days
 * (Student Details Attendance 2.png): "Tuesday 1 December 2026".
 */
export function formatFullCalendarDate(date: Date): string {
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** A calendar date as a date input's value: "2022-09-07". */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "2022-09-07" → midnight UTC on that day, the form a DATE column stores. */
export function fromIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

// Clock times (a time schedule's "HH:MM" text) belong to no day or time zone,
// so they are only rewritten, never read as a Date.

/**
 * A 24-hour "HH:MM" as the schedules show it: "14:00" → "02:00 PM",
 * "00:30" → "12:30 AM". The hour keeps its leading zero, as in
 * Time Schedule.png. Text that isn't "HH:MM" comes back unchanged.
 */
export function formatClockTime(time: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return time;
  const hour = Number(match[1]);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(hour12).padStart(2, "0")}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * A 24-hour "HH:MM" in the BR-G6 form, without the hour's leading zero:
 * "09:00" → "9:00 AM", "14:30" → "2:30 PM". Used where the design writes
 * times that way (the printable class routine). Text that isn't "HH:MM"
 * comes back unchanged.
 */
export function formatShortClockTime(time: string): string {
  const padded = formatClockTime(time);
  return padded === time ? time : padded.replace(/^0/, "");
}

/**
 * A moment in the school's time zone, as printouts stamp it:
 * "15 Dec 2026, 05:40 AM" (the hour keeps its zero, as Class Routine 2.png).
 */
export function formatDateTime(date: Date): string {
  const parts = zonedParts(date);
  const clock = [parts.hour, parts.minute]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return `${dayMonthYear(parts)}, ${formatClockTime(clock)}`;
}

/**
 * A moment in the school's time zone as lists show it (BR-G6), the hour
 * without its leading zero: "05 Dec 2026, 5:12 AM" (a homework's Submitted
 * At).
 */
export function formatListDateTime(date: Date): string {
  const parts = zonedParts(date);
  const clock = [parts.hour, parts.minute]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return `${dayMonthYear(parts)}, ${formatShortClockTime(clock)}`;
}

/** Today's date at the school, as "2026-12-14". */
export function todayAtSchool(now: Date = new Date()): string {
  const { year, month, day } = zonedParts(now);
  return [year, month, day]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
}
