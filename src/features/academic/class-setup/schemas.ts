// A-06 Class Setup form: one class, its sections, a status. The same schema
// runs in the form and again in the server action.
import * as z from "zod";
import {
  parseRecordId,
  statusSchema,
  type RecordStatusValue,
} from "@/lib/record";

export const CLASS_SETUP_MESSAGES = {
  classRequired: "Class is required",
  sectionsRequired: "Select at least one section",
  alreadySetUp: "This class is already set up",
  classGone: "The selected class is no longer available",
  sectionsGone: "One or more selected sections are no longer available",
  noClasses: "No classes available. Add a class on the Class page first.",
  noSections: "No active sections. Add one on the Section page first.",
  classInUse:
    "This class is used in Subject Assign, so its setup can't move to another class.",
  classHasStudents:
    "This class has students, so its setup can't move to another class.",
  setupInUse:
    "This class setup is used in Subject Assign and can't be deleted.",
  setupsInUse:
    "Some selected class setups are used in Subject Assign. Nothing was deleted.",
  classInRoutine:
    "This class is used in the class routine, so its setup can't move to another class.",
  setupInRoutine:
    "This class setup is used in the class routine and can't be deleted.",
  setupsInRoutine:
    "Some selected class setups are used in the class routine. Nothing was deleted.",
  classInExamRoutine:
    "This class is used in the exam routine, so its setup can't move to another class.",
  setupInExamRoutine:
    "This class setup is used in the exam routine and can't be deleted.",
  setupsInExamRoutine:
    "Some selected class setups are used in the exam routine. Nothing was deleted.",
  classInExamAssign:
    "This class is used in exam assigns, so its setup can't move to another class.",
  setupInExamAssign:
    "This class setup is used in exam assigns and can't be deleted.",
  setupsInExamAssign:
    "Some selected class setups are used in exam assigns. Nothing was deleted.",
  classInHomework:
    "This class is used in homework, so its setup can't move to another class.",
  setupInHomework: "This class setup is used in homework and can't be deleted.",
  setupsInHomework:
    "Some selected class setups are used in homework. Nothing was deleted.",
} as const;

const M = CLASS_SETUP_MESSAGES;

/** More sections than any one class has; it only caps a tampered request. */
const MAX_SECTIONS = 200;

const sectionIdSchema = z
  .number({ error: M.sectionsGone })
  .int(M.sectionsGone)
  .min(1, M.sectionsGone)
  .max(2_147_483_647, M.sectionsGone);

export const classSetupSchema = z.object({
  // The select's value ("" until a class is chosen). A number is accepted
  // too, so the parsed values can be checked again on the server.
  classId: z
    .union([z.string(), z.number()], { error: M.classRequired })
    .transform((value, ctx) => {
      const id = parseRecordId(String(value).trim());
      if (id === null) {
        ctx.addIssue({ code: "custom", message: M.classRequired });
        return z.NEVER;
      }
      return id;
    }),
  sectionIds: z
    .array(sectionIdSchema, { error: M.sectionsRequired })
    .min(1, M.sectionsRequired)
    .max(MAX_SECTIONS, M.sectionsGone)
    .transform((ids) => [...new Set(ids)].sort((a, b) => a - b)),
  status: statusSchema,
});

export type ClassSetupInput = z.input<typeof classSetupSchema>;
export type ClassSetupValues = z.output<typeof classSetupSchema>;

/** A row of the Class Setup list (Class Setup.png). */
export type ClassSetupRow = {
  id: number;
  className: string;
  status: RecordStatusValue;
  /** Its sections, sorted by name: shown as pills. */
  sections: { id: number; name: string }[];
};

/** A setup as the edit page loads it. */
export type ClassSetupRecord = {
  id: number;
  classId: number;
  status: RecordStatusValue;
  sectionIds: number[];
};

/** One choice of the Class select or the Section checkboxes. */
export type Choice = { id: number; label: string };

export type ClassSetupOptions = { classes: Choice[]; sections: Choice[] };
