// A-12 Add / Edit Time Schedule form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import {
  CLOCK_TIME,
  endsAfterStart,
  TIME_SCHEDULE_MESSAGES,
  TIME_SCHEDULE_TYPES,
  type TimeScheduleTypeValue,
} from "./rules";

const M = TIME_SCHEDULE_MESSAGES;

function clockTime(required: string, invalid: string) {
  return (
    z
      .string({ error: required })
      .trim()
      // abort: an empty time is only missing, not also "not a valid time".
      .min(1, { error: required, abort: true })
      .regex(CLOCK_TIME, invalid)
  );
}

export const timeScheduleSchema = z
  .object({
    type: z.enum(TIME_SCHEDULE_TYPES, { error: M.typeRequired }),
    status: statusSchema,
    startTime: clockTime(M.startRequired, M.startInvalid),
    endTime: clockTime(M.endRequired, M.endInvalid),
  })
  .superRefine((values, ctx) => {
    // Only two real times can be compared; a missing one has its own message.
    const { startTime, endTime } = values;
    if (!CLOCK_TIME.test(startTime) || !CLOCK_TIME.test(endTime)) return;
    if (!endsAfterStart(startTime, endTime)) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: M.endNotLater,
      });
    }
  });

export type TimeScheduleInput = z.input<typeof timeScheduleSchema>;
export type TimeScheduleValues = z.output<typeof timeScheduleSchema>;

/** A row of the Time Schedule table (Time Schedule.png). */
export type TimeScheduleRow = {
  id: number;
  type: TimeScheduleTypeValue;
  /** "HH:MM", 24-hour. */
  startTime: string;
  endTime: string;
  status: RecordStatusValue;
};
