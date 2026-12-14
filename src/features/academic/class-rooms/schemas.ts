// A-13 Add / Edit Class Room form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { normalizeName } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import { CLASS_ROOM_MESSAGES, readCapacity, ROOM_NO_MAX_LENGTH } from "./rules";

const M = CLASS_ROOM_MESSAGES;

export const classRoomSchema = z.object({
  // Trimmed, inner spaces collapsed, as names are: " 101 " is "101".
  roomNo: z
    .string({ error: M.roomNoRequired })
    .transform(normalizeName)
    .pipe(
      z
        .string()
        .min(1, M.roomNoRequired)
        .max(ROOM_NO_MAX_LENGTH, M.roomNoTooLong),
    ),
  // The field's text. A number is accepted too, so the parsed values can be
  // checked again on the server.
  capacity: z
    .union([z.string(), z.number()], { error: M.capacityRequired })
    .transform((value, ctx) => {
      const result = readCapacity(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: result.message });
        return z.NEVER;
      }
      return result.capacity;
    }),
  status: statusSchema,
});

export type ClassRoomInput = z.input<typeof classRoomSchema>;
export type ClassRoomValues = z.output<typeof classRoomSchema>;

/** A row of the Class Room table (Class Room.png). */
export type ClassRoomRow = {
  id: number;
  roomNo: string;
  capacity: number;
  status: RecordStatusValue;
};
