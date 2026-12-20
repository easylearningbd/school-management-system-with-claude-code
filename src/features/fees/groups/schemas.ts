// A-43 Add / Edit Fees Group form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { nameSchema } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import { feesDescriptionSchema } from "../schemas";

export const feesGroupSchema = z.object({
  // BR-G1: trimmed, inner spaces collapsed, 1-100 characters.
  name: nameSchema,
  status: statusSchema,
  description: feesDescriptionSchema,
  // Online Admission Fees: Yes marks the group for Admission Fees only (BR-F6).
  isOnlineAdmissionFee: z.boolean(),
});

export type FeesGroupInput = z.input<typeof feesGroupSchema>;
export type FeesGroupValues = z.output<typeof feesGroupSchema>;

/** A row of the Fees Group table (Fees Group 2.png). */
export type FeesGroupRow = {
  id: number;
  name: string;
  description: string | null;
  isOnlineAdmissionFee: boolean;
  status: RecordStatusValue;
};
