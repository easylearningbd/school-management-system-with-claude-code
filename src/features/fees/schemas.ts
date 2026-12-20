// Form pieces the fees setup pages share. The same schemas run in the forms
// and again in the server actions.
import * as z from "zod";
import { FEES_DESCRIPTION_MAX, FEES_DESCRIPTION_TOO_LONG } from "./rules";

/** Optional: trimmed, at most 500 characters, and "" is no description (NULL). */
export const feesDescriptionSchema = z
  .string()
  // A paste far over the limit is cut before it is checked.
  .max(FEES_DESCRIPTION_MAX * 4, FEES_DESCRIPTION_TOO_LONG)
  .nullish()
  .transform((value, ctx) => {
    const text = (value ?? "").trim();
    if (text.length > FEES_DESCRIPTION_MAX) {
      ctx.addIssue({ code: "custom", message: FEES_DESCRIPTION_TOO_LONG });
      return z.NEVER;
    }
    return text === "" ? null : text;
  });
