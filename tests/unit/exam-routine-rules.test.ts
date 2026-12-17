// Exam Routine rules (BR-R4 rules 1–5, BR-G6) and the form's schema: every
// message the brief names, the checks of a save against what the database
// holds, and the PDF grid (dates × the Exam slots the exam uses).
import { describe, expect, it } from "vitest";
import {
  EXAM_ROUTINE_MESSAGES as M,
  activeExamSlots,
  examDateLabel,
  examGrid,
  examGroupProblem,
  examRaceProblem,
  examRoutinePdfName,
  examRowErrors,
  examWeekday,
  papersLeftBehind,
  planExamDay,
  sortPapers,
  type ExamFacts,
  type ExamGroup,
  type ExamRow,
  type OtherPaper,
  type SheetPaper,
} from "@/features/routines/exam-routine/rules";
import {
  examKeySchema,
  examRoutineSchema,
} from "@/features/routines/exam-routine/schemas";
import { routineFieldErrors } from "@/features/routines/class-routine/schemas";

const GROUP: ExamGroup = {
  classId: 1,
  sectionId: 1,
  examTypeId: 7,
  examDate: "2026-11-22",
};

const ROW: ExamRow = { subjectId: 1, timeScheduleId: 10, classRoomId: 200 };

function facts(over: Partial<ExamFacts> = {}): ExamFacts {
  return {
    className: "Three",
    sectionName: "B",
    classOpen: true,
    sectionOpen: true,
    examType: { id: 7, name: "Final Exam", status: "ACTIVE" },
    assign: {
      status: "ACTIVE",
      items: [
        { subjectId: 1, subjectName: "Math", subjectStatus: "ACTIVE" },
        { subjectId: 2, subjectName: "English", subjectStatus: "ACTIVE" },
      ],
    },
    slots: [
      {
        id: 10,
        type: "EXAM",
        status: "ACTIVE",
        startTime: "09:00",
        endTime: "09:59",
      },
      {
        id: 11,
        type: "EXAM",
        status: "ACTIVE",
        startTime: "10:00",
        endTime: "10:59",
      },
      {
        id: 12,
        type: "EXAM",
        status: "INACTIVE",
        startTime: "12:00",
        endTime: "12:59",
      },
      {
        id: 13,
        type: "CLASS",
        status: "ACTIVE",
        startTime: "08:00",
        endTime: "08:59",
      },
    ],
    rooms: [
      { id: 200, roomNo: "106", status: "ACTIVE" },
      { id: 201, roomNo: "107", status: "ACTIVE" },
      { id: 202, roomNo: "108", status: "INACTIVE" },
    ],
    saved: null,
    sameDayTaken: false,
    examPapers: [],
    datePapers: [],
    ...over,
  };
}

function other(over: Partial<OtherPaper> = {}): OtherPaper {
  return {
    classId: 3,
    sectionId: 4,
    timeScheduleId: 10,
    classRoomId: 201,
    subjectId: 2,
    examDate: "2026-11-22",
    className: "Four",
    sectionName: "A",
    examTypeName: "Final Exam",
    subjectName: "English",
    roomNo: "107",
    ...over,
  };
}

describe("dates", () => {
  it("are shown as BR-G6 dates with their weekday", () => {
    expect(examDateLabel("2026-11-22")).toBe("22 Nov 2026");
    expect(examWeekday("2026-11-22")).toBe("Sunday");
    expect(examWeekday("2026-11-28")).toBe("Saturday");
    expect(examWeekday("2026-12-04")).toBe("Friday");
  });
});

describe("messages", () => {
  it("say what the brief says", () => {
    expect(M.dayTaken("Three (B)", "Final Exam", "22 Nov 2026")).toBe(
      "Three (B) already has a Final Exam routine on 22 Nov 2026. Edit that one instead.",
    );
    expect(M.dayTaken("Three (B)", "Annual Exam", "22 Nov 2026")).toBe(
      "Three (B) already has an Annual Exam routine on 22 Nov 2026. Edit that one instead.",
    );
    expect(
      M.subjectInExam("Math", "Final Exam", "Three (B)", "23 Nov 2026"),
    ).toBe("Math is already in the Final Exam of Three (B) on 23 Nov 2026.");
    expect(
      M.roomBooked(
        "106",
        "22 Nov 2026",
        "09:00 – 09:59",
        "Four (A)",
        "Final Exam",
      ),
    ).toBe(
      "Room 106 is already booked on 22 Nov 2026 at 09:00 – 09:59 (Four (A), Final Exam).",
    );
    expect(
      M.classBusy(
        "Three (B)",
        "English",
        "Mid Term Exam",
        "22 Nov 2026",
        "09:00 – 09:59",
      ),
    ).toBe(
      "Three (B) already has English (Mid Term Exam) on 22 Nov 2026 at 09:00 – 09:59.",
    );
    expect(M.subjectInRoutine("Math", "Final Exam", "Three (B)")).toBe(
      "Math is in the Final Exam routine of Three (B). Remove it there first.",
    );
    expect(M.confirmDelete("Final Exam", "Three (B)", "22 Nov 2026")).toBe(
      "Delete the Final Exam routine of Three (B) on 22 Nov 2026?",
    );
    expect(M.deleteDetail).toBe("Its papers are deleted too.");
    expect(M.timeTaken).toBe(
      "This time was just taken. Refresh and try again.",
    );
    expect(M.noSlots).toBe(
      "No exam time slots yet. Add them in Academic ▸ Time Schedule (type Exam).",
    );
  });
});

describe("activeExamSlots", () => {
  it("keeps the active Exam slots, by start time", () => {
    expect(activeExamSlots(facts().slots).map((slot) => slot.id)).toEqual([
      10, 11,
    ]);
  });
});

describe("examGroupProblem", () => {
  it("accepts an open class-section, an active type and a free date", () => {
    expect(examGroupProblem(GROUP, facts())).toBeNull();
  });

  it("refuses a class or section that is gone or no longer linked", () => {
    expect(examGroupProblem(GROUP, facts({ className: null }))).toEqual({
      field: "classId",
      message: M.classGone,
    });
    expect(examGroupProblem(GROUP, facts({ classOpen: false }))?.field).toBe(
      "classId",
    );
    expect(examGroupProblem(GROUP, facts({ sectionOpen: false }))).toEqual({
      field: "sectionId",
      message: M.sectionGone,
    });
  });

  it("refuses an inactive exam type, unless the edited routine already has it", () => {
    const inactive = { id: 7, name: "Final Exam", status: "INACTIVE" as const };
    expect(examGroupProblem(GROUP, facts({ examType: inactive }))).toEqual({
      field: "examTypeId",
      message: M.typeGone,
    });
    expect(examGroupProblem(GROUP, facts({ examType: null }))?.field).toBe(
      "examTypeId",
    );
    expect(
      examGroupProblem(
        GROUP,
        facts({
          examType: inactive,
          saved: { examTypeId: 7, classRoomIds: [] },
        }),
      ),
    ).toBeNull();
    // Saved with another type: this one is still a new choice.
    expect(
      examGroupProblem(
        GROUP,
        facts({
          examType: inactive,
          saved: { examTypeId: 8, classRoomIds: [] },
        }),
      )?.field,
    ).toBe("examTypeId");
  });

  it("needs Exam time slots and a Subject Assign", () => {
    expect(
      examGroupProblem(GROUP, facts({ slots: facts().slots.slice(2) })),
    ).toEqual({ field: "rows", message: M.noSlots });
    expect(examGroupProblem(GROUP, facts({ assign: null }))).toEqual({
      field: "rows",
      message:
        "No subjects are assigned to Three (B). Add them in Subject Assign first.",
    });
    expect(
      examGroupProblem(
        GROUP,
        facts({ assign: { status: "INACTIVE", items: [] } }),
      )?.field,
    ).toBe("rows");
  });

  it("rule 1: one routine per class-section, exam type and date", () => {
    expect(examGroupProblem(GROUP, facts({ sameDayTaken: true }))).toEqual({
      field: "examDate",
      message:
        "Three (B) already has a Final Exam routine on 22 Nov 2026. Edit that one instead.",
    });
  });
});

describe("examRowErrors", () => {
  it("accepts assigned subjects at active Exam slots in active rooms", () => {
    expect(
      examRowErrors(
        GROUP,
        [ROW, { subjectId: 2, timeScheduleId: 11, classRoomId: 201 }],
        facts(),
      ),
    ).toEqual({});
  });

  it("refuses a subject outside the Subject Assign, or an inactive one", () => {
    const assign = {
      status: "ACTIVE" as const,
      items: [
        {
          subjectId: 1,
          subjectName: "Math",
          subjectStatus: "INACTIVE" as const,
        },
      ],
    };
    expect(examRowErrors(GROUP, [{ ...ROW, subjectId: 9 }], facts())).toEqual({
      "rows.0.subjectId":
        "This subject is not in the Subject Assign of Three (B).",
    });
    expect(examRowErrors(GROUP, [ROW], facts({ assign }))).toEqual({
      "rows.0.subjectId": M.subjectGone,
    });
  });

  it("refuses a Class slot, an inactive slot or an unknown one", () => {
    for (const timeScheduleId of [12, 13, 99]) {
      expect(
        examRowErrors(GROUP, [{ ...ROW, timeScheduleId }], facts()),
      ).toEqual({ "rows.0.timeScheduleId": M.timeGone });
    }
  });

  it("refuses an inactive room unless the edited routine already uses it", () => {
    const row = { ...ROW, classRoomId: 202 };
    expect(examRowErrors(GROUP, [row], facts())).toEqual({
      "rows.0.classRoomId": M.roomGone,
    });
    expect(
      examRowErrors(GROUP, [{ ...ROW, classRoomId: 999 }], facts()),
    ).toEqual({ "rows.0.classRoomId": M.roomGone });
    expect(
      examRowErrors(
        GROUP,
        [row],
        facts({ saved: { examTypeId: 7, classRoomIds: [202] } }),
      ),
    ).toEqual({});
  });

  it("rule 3: a subject once per exam, on another date too", () => {
    const papers = [
      other({
        classId: 1,
        sectionId: 1,
        subjectId: 1,
        subjectName: "Math",
        examDate: "2026-11-23",
      }),
    ];
    expect(examRowErrors(GROUP, [ROW], facts({ examPapers: papers }))).toEqual({
      "rows.0.subjectId":
        "Math is already in the Final Exam of Three (B) on 23 Nov 2026.",
    });
  });

  it("rule 4: a room once per date and slot, across classes and exams", () => {
    const papers = [other({ classRoomId: 200, roomNo: "106" })];
    expect(examRowErrors(GROUP, [ROW], facts({ datePapers: papers }))).toEqual({
      "rows.0.classRoomId":
        "Room 106 is already booked on 22 Nov 2026 at 09:00 – 09:59 (Four (A), Final Exam).",
    });
    // Another slot of the date: free.
    expect(
      examRowErrors(
        GROUP,
        [{ ...ROW, timeScheduleId: 11 }],
        facts({ datePapers: papers }),
      ),
    ).toEqual({});
  });

  it("rule 5: a class-section sits one paper per date and slot, across exam types", () => {
    const papers = [
      other({
        classId: 1,
        sectionId: 1,
        classRoomId: 201,
        examTypeName: "Mid Term Exam",
        subjectName: "English",
      }),
    ];
    expect(examRowErrors(GROUP, [ROW], facts({ datePapers: papers }))).toEqual({
      "rows.0.timeScheduleId":
        "Three (B) already has English (Mid Term Exam) on 22 Nov 2026 at 09:00 – 09:59.",
    });
    // Another section at that time: not this class-section's clash.
    expect(
      examRowErrors(
        GROUP,
        [ROW],
        facts({ datePapers: [{ ...papers[0]!, sectionId: 2 }] }),
      ),
    ).toEqual({});
  });

  it("puts each message on its own row, one per field", () => {
    const papers = [
      other({ classRoomId: 201, roomNo: "107", timeScheduleId: 11 }),
    ];
    const errors = examRowErrors(
      GROUP,
      [ROW, { subjectId: 9, timeScheduleId: 11, classRoomId: 201 }],
      facts({ datePapers: papers }),
    );
    expect(errors).toEqual({
      "rows.1.subjectId":
        "This subject is not in the Subject Assign of Three (B).",
      "rows.1.classRoomId":
        "Room 107 is already booked on 22 Nov 2026 at 10:00 – 10:59 (Four (A), Final Exam).",
    });
  });
});

describe("planExamDay", () => {
  it("is ok when nothing is wrong", () => {
    expect(planExamDay(GROUP, [ROW], facts())).toEqual({ ok: true });
  });

  it("stops at the routine's problem before looking at the rows", () => {
    expect(
      planExamDay(
        GROUP,
        [{ ...ROW, subjectId: 9 }],
        facts({ sameDayTaken: true }),
      ),
    ).toEqual({
      ok: false,
      problem: {
        field: "examDate",
        message: expect.stringContaining("already has"),
      },
      rowErrors: {},
    });
  });

  it("returns the rows' messages", () => {
    expect(
      planExamDay(GROUP, [{ ...ROW, timeScheduleId: 13 }], facts()),
    ).toEqual({
      ok: false,
      problem: null,
      rowErrors: { "rows.0.timeScheduleId": M.timeGone },
    });
  });
});

describe("papersLeftBehind (Subject Assign's guard)", () => {
  const papers = [
    { subjectId: 3, subjectName: "Physics", examTypeName: "Mid Term Exam" },
    { subjectId: 2, subjectName: "Math", examTypeName: "Final Exam" },
    { subjectId: 2, subjectName: "Math", examTypeName: "First Term Exam" },
  ];

  it("names the first subject (then exam type) a delete would leave behind", () => {
    expect(papersLeftBehind(papers, [], "Three (B)")).toBe(
      "Math is in the Final Exam routine of Three (B). Remove it there first.",
    );
  });

  it("is null when the edit keeps every subject with papers", () => {
    expect(papersLeftBehind(papers, [2, 3, 9], "Three (B)")).toBeNull();
    expect(papersLeftBehind([], [], "Three (B)")).toBeNull();
  });

  it("names a subject the edit drops", () => {
    expect(papersLeftBehind(papers, [2], "Three (B)")).toBe(
      "Physics is in the Mid Term Exam routine of Three (B). Remove it there first.",
    );
  });
});

describe("examRaceProblem", () => {
  it("puts rule 1's index under Date, a paper's on the form", () => {
    expect(examRaceProblem("uq_exam_routine_day")).toEqual({
      field: "examDate",
      message: M.timeTaken,
    });
    for (const index of [
      "uq_paper_routine_slot",
      "uq_paper_exam_subject",
      "uq_paper_room_slot",
      "uq_paper_class_slot",
      null,
    ]) {
      expect(examRaceProblem(index)).toEqual({
        field: null,
        message: M.timeTaken,
      });
    }
  });
});

function paper(over: Partial<SheetPaper>): SheetPaper {
  return {
    examDate: "2026-11-22",
    timeScheduleId: 10,
    startTime: "09:00",
    endTime: "09:59",
    subjectName: "English",
    roomNo: "106",
    ...over,
  };
}

describe("sortPapers", () => {
  it("orders by date, then start time", () => {
    const papers = [
      paper({ examDate: "2026-11-23", subjectName: "Math" }),
      paper({
        timeScheduleId: 11,
        startTime: "14:00",
        endTime: "14:59",
        subjectName: "Science",
      }),
      paper({ subjectName: "English" }),
    ];
    expect(sortPapers(papers).map((p) => p.subjectName)).toEqual([
      "English",
      "Science",
      "Math",
    ]);
  });
});

describe("examGrid", () => {
  it("has a row per date and a column per used Exam slot only, with '-' cells empty", () => {
    const english = paper({ subjectName: "English", roomNo: "106" });
    const science = paper({
      examDate: "2026-11-22",
      timeScheduleId: 14,
      startTime: "14:00",
      endTime: "14:59",
      subjectName: "Science",
      roomNo: "107",
    });
    const math = paper({ examDate: "2026-11-24", subjectName: "Math" });
    const grid = examGrid([math, science, english]);
    expect(grid.columns).toEqual([
      {
        id: 10,
        startTime: "09:00",
        endTime: "09:59",
        label: "9:00 AM - 9:59 AM",
      },
      {
        id: 14,
        startTime: "14:00",
        endTime: "14:59",
        label: "2:00 PM - 2:59 PM",
      },
    ]);
    expect(grid.rows).toEqual([
      {
        examDate: "2026-11-22",
        dateLabel: "22 Nov 2026",
        weekday: "Sunday",
        cells: [english, science],
      },
      {
        examDate: "2026-11-24",
        dateLabel: "24 Nov 2026",
        weekday: "Tuesday",
        cells: [math, null],
      },
    ]);
  });

  it("is empty without papers", () => {
    expect(examGrid([])).toEqual({ columns: [], rows: [] });
  });
});

describe("examRoutinePdfName", () => {
  it("names the file after the exam type, class and section", () => {
    expect(examRoutinePdfName("Final Exam", "Three", "B")).toBe(
      "exam-routine-final-exam-three-b.pdf",
    );
    expect(examRoutinePdfName("ZZ Test Exam", "ZZ Test Class 1", "ZZ A")).toBe(
      "exam-routine-zz-test-exam-zz-test-class-1-zz-a.pdf",
    );
  });
});

const VALID = {
  classId: "1",
  sectionId: "2",
  examTypeId: "7",
  examDate: "2026-11-22",
  rows: [
    { subjectId: "1", timeScheduleId: "10", classRoomId: "200" },
    { subjectId: "2", timeScheduleId: "11", classRoomId: "200" },
  ],
};

function errorsOf(input: unknown) {
  const parsed = examRoutineSchema.safeParse(input);
  if (parsed.success) throw new Error("the schema accepted the input");
  return routineFieldErrors(parsed.error);
}

describe("examRoutineSchema", () => {
  it("parses ids and keeps the date as YYYY-MM-DD", () => {
    expect(
      examRoutineSchema.parse({ ...VALID, examDate: " 2026-11-22 " }),
    ).toEqual({
      classId: 1,
      sectionId: 2,
      examTypeId: 7,
      examDate: "2026-11-22",
      rows: [
        { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
        { subjectId: 2, timeScheduleId: 11, classRoomId: 200 },
      ],
    });
  });

  it("asks for every field", () => {
    expect(
      errorsOf({
        classId: "",
        sectionId: "",
        examTypeId: "",
        examDate: "",
        rows: [{ subjectId: "", timeScheduleId: "", classRoomId: "" }],
      }),
    ).toEqual({
      classId: "Class is required",
      sectionId: "Section is required",
      examTypeId: "Type is required",
      examDate: "Date is required",
      "rows.0.subjectId": "Subject is required",
      "rows.0.timeScheduleId": "Time is required",
      "rows.0.classRoomId": "Room is required",
    });
  });

  it("needs at least one subject", () => {
    expect(errorsOf({ ...VALID, rows: [] })).toEqual({
      rows: "Add at least one subject",
    });
    expect(errorsOf({ ...VALID, rows: undefined })).toEqual({
      rows: "Add at least one subject",
    });
  });

  it("refuses a date that isn't a real YYYY-MM-DD date", () => {
    for (const examDate of ["2026-02-30", "22/11/2026", "2026-11-2"]) {
      expect(errorsOf({ ...VALID, examDate })).toEqual({
        examDate: "Enter the date as YYYY-MM-DD",
      });
    }
  });

  it("rule 2 and rule 3 in the form: the later row of a repeat gets the message", () => {
    expect(
      errorsOf({
        ...VALID,
        rows: [
          { subjectId: "1", timeScheduleId: "10", classRoomId: "200" },
          { subjectId: "1", timeScheduleId: "10", classRoomId: "201" },
          { subjectId: "", timeScheduleId: "11", classRoomId: "201" },
        ],
      }),
    ).toEqual({
      "rows.1.timeScheduleId": "Each time can be used once on this date",
      "rows.1.subjectId": "Each subject can be used once",
      "rows.2.subjectId": "Subject is required",
    });
  });
});

describe("examKeySchema", () => {
  it("is a class, section and exam type id", () => {
    expect(
      examKeySchema.parse({
        classId: "1",
        sectionId: 2,
        examTypeId: "7",
        other: 1,
      }),
    ).toEqual({ classId: 1, sectionId: 2, examTypeId: 7 });
    expect(examKeySchema.safeParse({ classId: "x" }).success).toBe(false);
  });
});
