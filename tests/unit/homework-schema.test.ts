import { describe, expect, it } from "vitest";
import {
  parseHomeworkFilter,
  withKnownChoices,
} from "@/features/homework/homework/filters";
import {
  homeworkInputFrom,
  homeworkSchema,
  toHomeworkFormData,
} from "@/features/homework/homework/schemas";
import { HOMEWORK_MESSAGES as H } from "@/features/homework/rules";

// A-27 Homework Add / Edit: the schema the form and the actions share, and
// the FormData it travels in; A-26's filters.

const BASE = {
  classId: "3",
  sectionId: "4",
  subjectId: "8",
  type: "DOCUMENTS",
  marks: "12.5",
  status: "ACTIVE",
  date: "2026-12-08",
  submissionDate: "2026-12-08",
  description: "",
  questionIds: [],
};

async function messages(input: Record<string, unknown>) {
  const result = await homeworkSchema.safeParseAsync(input);
  if (result.success) return {};
  const found: Record<string, string> = {};
  for (const issue of result.error.issues) {
    found[issue.path.join(".")] ??= issue.message;
  }
  return found;
}

describe("homeworkSchema", () => {
  it("names every required field of an empty form at once", async () => {
    expect(
      await messages({
        classId: "",
        sectionId: "",
        subjectId: "",
        type: "",
        marks: "",
        status: "ACTIVE",
        date: "",
        submissionDate: "",
      }),
    ).toEqual({
      classId: H.classRequired,
      sectionId: H.sectionRequired,
      subjectId: H.subjectRequired,
      type: H.typeRequired,
      date: H.dateRequired,
      submissionDate: H.submissionDateRequired,
    });
  });

  it("a Documents homework: typed marks as 12.50, no questions", async () => {
    const values = await homeworkSchema.parseAsync({
      ...BASE,
      questionIds: ["1", "2"],
      description: "  Read it.  ",
    });
    expect(values).toMatchObject({
      classId: 3,
      sectionId: 4,
      subjectId: 8,
      type: "DOCUMENTS",
      marks: "12.50",
      date: "2026-12-08",
      submissionDate: "2026-12-08",
      description: "Read it.",
      removeDocument: false,
      questionIds: [],
    });
  });

  it("a quiz: its questions once each, no typed marks", async () => {
    const values = await homeworkSchema.parseAsync({
      ...BASE,
      type: "QUIZ",
      marks: "abc",
      questionIds: ["5", 2, "5"],
    });
    expect(values).toMatchObject({ marks: null, questionIds: [5, 2] });
    expect(await messages({ ...BASE, type: "QUIZ" })).toEqual({
      questionIds: H.questionsRequired,
    });
    expect(
      await messages({
        ...BASE,
        type: "QUIZ",
        questionIds: Array.from({ length: 51 }, (_, i) => i + 1),
      }),
    ).toEqual({ questionIds: H.tooManyQuestions });
    expect(
      await messages({ ...BASE, type: "QUIZ", questionIds: ["x"] }),
    ).toEqual({ questionIds: H.questionGone });
  });

  it("checks marks, dates and the description together", async () => {
    expect(
      await messages({
        ...BASE,
        marks: "1000.5",
        date: "2026-02-30",
        submissionDate: "2026-12-01",
        description: "x".repeat(5001),
      }),
    ).toEqual({
      marks: H.marksTooHigh,
      date: H.dateInvalid,
      description: H.descriptionTooLong,
    });
    expect(await messages({ ...BASE, submissionDate: "2026-12-07" })).toEqual({
      submissionDate: H.submissionBeforeDate,
    });
    // An empty Date hides no other message.
    expect(await messages({ ...BASE, date: "", marks: "0" })).toEqual({
      date: H.dateRequired,
      marks: H.marksInvalid,
    });
  });

  it("travels in a FormData and parses the same again", async () => {
    const values = await homeworkSchema.parseAsync({
      ...BASE,
      type: "QUIZ",
      questionIds: [7, 3],
      removeDocument: true,
      description: "Do it",
    });
    const again = await homeworkSchema.parseAsync(
      homeworkInputFrom(toHomeworkFormData(values)),
    );
    expect(again).toEqual(values);
  });
});

describe("the Homework list's filters", () => {
  it("reads ?class=, ?section= (with a class), ?subject= and ?q=", () => {
    expect(
      parseHomeworkFilter({
        class: "3",
        section: "4",
        subject: "x",
        q: "  english   three  ",
      }),
    ).toEqual({
      classId: 3,
      sectionId: 4,
      subjectId: null,
      words: ["english", "three"],
    });
    expect(parseHomeworkFilter({ section: "4" }).sectionId).toBeNull();
  });

  it("ignores an id its select doesn't offer", () => {
    const choices = {
      classes: [{ id: 3, sections: [{ id: 4 }] }],
      subjects: [{ id: 8 }],
    };
    expect(
      withKnownChoices(
        { classId: 3, sectionId: 9, subjectId: 8, words: [] },
        choices,
      ),
    ).toEqual({ classId: 3, sectionId: null, subjectId: 8, words: [] });
    expect(
      withKnownChoices(
        { classId: 5, sectionId: 4, subjectId: 2, words: [] },
        choices,
      ),
    ).toEqual({ classId: null, sectionId: null, subjectId: null, words: [] });
  });
});
