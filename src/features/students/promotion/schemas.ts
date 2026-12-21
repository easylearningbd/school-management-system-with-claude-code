// A-34 Promote Students: the Search card's schema (the browser, and the
// server when it reads the URL) and the promotion's (the list checks the
// ticked rows with it before asking to confirm; promoteStudents checks the
// whole request again). CLAUDE.md §6: one schema for both sides.
import * as z from "zod";
import { firstParam, requiredId } from "@/features/attendance/schemas";
import type { FieldErrors } from "@/lib/action-result";
import { recordIdSchema } from "@/lib/record";
import {
  isPromoteTarget,
  parseRollNo,
  PROMOTE_MAX_ROWS,
  PROMOTE_MESSAGES as M,
  PROMOTE_TARGETS,
  type PromoteTarget,
  repeatedRolls,
  rollField,
  sameClassProblem,
} from "./rules";

// ---------------------------------------------------------------------------
// The Search card: Class, Section, Promote Session, Promote Class, Promote
// Section. It lives in the URL (?class=&section=&session=&toClass=
// &toSection=; session is SAME or NEXT, never an id).

export const PROMOTE_PARAM = {
  class: "class",
  section: "section",
  session: "session",
  toClass: "toClass",
  toSection: "toSection",
} as const;

/** The card's values: select values, "" for none. */
export type PromoteSearchValues = {
  class: string;
  section: string;
  session: string;
  toClass: string;
  toSection: string;
};

/** A search the page runs. */
export type PromoteSearch = {
  fromClassId: number;
  fromSectionId: number;
  target: PromoteTarget;
  toClassId: number;
  toSectionId: number;
};

export const promoteSearchSchema = z
  .object({
    class: requiredId(M.selectClass),
    section: requiredId(M.selectSection),
    session: z.string().transform((value, ctx) => {
      if (!isPromoteTarget(value)) {
        ctx.addIssue({ code: "custom", message: M.selectSession });
        return z.NEVER;
      }
      return value;
    }),
    toClass: requiredId(M.selectClass),
    toSection: requiredId(M.selectSection),
  })
  .transform((values, ctx): PromoteSearch => {
    const search: PromoteSearch = {
      fromClassId: values.class,
      fromSectionId: values.section,
      target: values.session,
      toClassId: values.toClass,
      toSectionId: values.toSection,
    };
    const same = sameClassProblem(
      search.target,
      { classId: search.fromClassId, sectionId: search.fromSectionId },
      { classId: search.toClassId, sectionId: search.toSectionId },
    );
    if (same) {
      ctx.addIssue({ code: "custom", message: same, path: ["toSection"] });
      return z.NEVER;
    }
    return search;
  });

/** What the card offers (promoteOptions). */
export type PromoteSearchChoices = {
  classes: readonly { id: number; sections: readonly { id: number }[] }[];
  /** The Promote Session choices; `error` refuses one (an inactive 2027). */
  sessions: readonly { value: PromoteTarget; error: string | null }[];
};

export type ParsedPromoteSearch = {
  values: PromoteSearchValues;
  /** The search to run, or null: none yet, or the card shows errors. */
  search: PromoteSearch | null;
  errors: FieldErrors;
};

/**
 * The page's search, from its URL. Nothing chosen: no search yet.
 * Otherwise the card's schema runs as on Search, and a class, section or
 * session the card doesn't offer (an old link, a made-up id) is refused
 * like an empty one.
 */
export function parsePromoteSearch(
  params: Record<string, string | string[] | undefined>,
  choices: PromoteSearchChoices,
): ParsedPromoteSearch {
  const values: PromoteSearchValues = {
    class: firstParam(params[PROMOTE_PARAM.class]),
    section: firstParam(params[PROMOTE_PARAM.section]),
    session: firstParam(params[PROMOTE_PARAM.session]),
    toClass: firstParam(params[PROMOTE_PARAM.toClass]),
    toSection: firstParam(params[PROMOTE_PARAM.toSection]),
  };
  if (Object.values(values).every((value) => value === "")) {
    return { values, search: null, errors: {} };
  }
  const errors: FieldErrors = {};
  const clearUnoffered = (
    classField: "class" | "toClass",
    sectionField: "section" | "toSection",
  ) => {
    const classId = Number(values[classField]);
    const schoolClass = choices.classes.find((c) => c.id === classId);
    if (values[classField] !== "" && !schoolClass) {
      values[classField] = "";
      values[sectionField] = "";
    } else if (
      schoolClass &&
      values[sectionField] !== "" &&
      !schoolClass.sections.some((s) => s.id === Number(values[sectionField]))
    ) {
      values[sectionField] = "";
    }
  };
  // What isn't offered is cleared first, so the schema names it as missing.
  clearUnoffered("class", "section");
  clearUnoffered("toClass", "toSection");
  const session = choices.sessions.find((s) => s.value === values.session);
  if (values.session !== "" && !session) values.session = "";

  const parsed = promoteSearchSchema.safeParse(values);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (field !== "" && !(field in errors)) errors[field] = issue.message;
    }
    return { values, search: null, errors };
  }
  if (session?.error) {
    return { values, search: null, errors: { session: session.error } };
  }
  return { values, search: parsed.data, errors };
}

/** The URL of a search, as the card's Search opens it. */
export function promoteSearchQuery(search: PromoteSearch): string {
  const query = new URLSearchParams();
  query.set(PROMOTE_PARAM.class, String(search.fromClassId));
  query.set(PROMOTE_PARAM.section, String(search.fromSectionId));
  query.set(PROMOTE_PARAM.session, search.target);
  query.set(PROMOTE_PARAM.toClass, String(search.toClassId));
  query.set(PROMOTE_PARAM.toSection, String(search.toSectionId));
  return query.toString();
}

// ---------------------------------------------------------------------------
// The promotion: the session the page showed, the search, and the ticked
// rows with their typed rolls. Each roll's message goes under its row,
// keyed by the student (rollField), as the rows are paged in the browser.

const rowSchema = z.object({
  studentId: recordIdSchema,
  rollNo: z.string().max(20),
});

export const promoteStudentsSchema = z
  .object({
    sessionId: recordIdSchema,
    fromClassId: recordIdSchema,
    fromSectionId: recordIdSchema,
    target: z.enum(PROMOTE_TARGETS),
    toClassId: recordIdSchema,
    toSectionId: recordIdSchema,
    rows: z
      .array(rowSchema)
      .min(1, M.selectStudents)
      .max(PROMOTE_MAX_ROWS, M.tooMany),
  })
  .transform((input, ctx) => {
    const same = sameClassProblem(
      input.target,
      { classId: input.fromClassId, sectionId: input.fromSectionId },
      { classId: input.toClassId, sectionId: input.toSectionId },
    );
    if (same) {
      ctx.addIssue({ code: "custom", message: same, path: ["toSectionId"] });
      return z.NEVER;
    }
    const ids = new Set(input.rows.map((row) => row.studentId));
    if (ids.size !== input.rows.length) {
      // Only a hand-made request repeats a student.
      ctx.addIssue({ code: "custom", message: M.listChanged, path: ["rows"] });
      return z.NEVER;
    }
    const rows: { studentId: number; rollNo: number }[] = [];
    let invalid = false;
    for (const row of input.rows) {
      const roll = parseRollNo(row.rollNo);
      if (roll.ok) {
        rows.push({ studentId: row.studentId, rollNo: roll.rollNo });
      } else {
        invalid = true;
        ctx.addIssue({
          code: "custom",
          message: roll.error,
          path: [rollField(row.studentId)],
        });
      }
    }
    for (const [studentId, message] of repeatedRolls(rows)) {
      invalid = true;
      ctx.addIssue({ code: "custom", message, path: [rollField(studentId)] });
    }
    if (invalid) return z.NEVER;
    return { ...input, rows };
  });

export type PromoteStudentsInput = z.input<typeof promoteStudentsSchema>;
export type PromoteStudentsValues = z.output<typeof promoteStudentsSchema>;

/** The schema's messages: each by its field (a row's is rollField). */
export function promoteFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.map(String).join(".") || "form";
    if (!(field in fieldErrors)) fieldErrors[field] = issue.message;
  }
  return fieldErrors;
}
