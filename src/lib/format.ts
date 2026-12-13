// Display formats shared by every screen. Dates follow BR-G6 ("05 Dec 2026")
// and are read in the school's time zone, not the server's or the browser's.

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
};

const zoned = new Intl.DateTimeFormat("en-US", {
  timeZone: SCHOOL_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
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

/** "Kamal Hossain" → "KH"; a single word gives one letter. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return "";
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return [first, last]
    .map((word) => (word ? Array.from(word)[0] : ""))
    .join("")
    .toUpperCase();
}
