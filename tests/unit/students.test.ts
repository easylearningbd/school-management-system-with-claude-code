// Student Create / Edit rules and schema (PRD §4.3, BR-P1…BR-P5, BR-G5):
// messages, limits, dates, the account, document rows, the per-save file
// limits, the choices the server still offers, and the FormData round trip.
import { describe, expect, it } from "vitest";
import {
  activeOrKept,
  choiceProblems,
  classSectionLabel,
  DETAILS_TABS,
  loginEmailOf,
  parseDetailsTab,
  parseStudentFilter,
  placeholderEmail,
  rollNoOf,
  rollNoTaken,
  saveFilesProblem,
  STUDENT_MESSAGES as M,
  usernameFor,
  type StudentChoices,
} from "@/features/students/students/rules";
import {
  studentFieldErrors,
  studentInputFrom,
  studentSchema,
  toStudentFormData,
  type StudentInput,
} from "@/features/students/students/schemas";
import { SAVE_MAX_BYTES } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fileOf(head: number[], size: number, name: string): File {
  const bytes = new Uint8Array(Math.max(size, head.length));
  bytes.set(head);
  return new File([bytes], name);
}

/** A valid minimal create form, as the browser fills it in. */
function form(overrides: Partial<StudentInput> = {}): StudentInput {
  return {
    admissionNo: "ZZT-001",
    rollNo: "14",
    firstName: " Erica ",
    lastName: "Foster",
    arabicName: "",
    dateOfBirth: "2018-04-04",
    gender: "",
    religion: "",
    bloodGroup: "",
    studentCategoryId: "",
    status: "ACTIVE",
    image: undefined,
    removeImage: false,
    departmentId: "6",
    classId: "3",
    sectionId: "2",
    shiftId: "",
    admissionDate: "2026-10-03",
    attendedPreviously: false,
    previousSchoolInfo: "",
    previousSchoolFile: undefined,
    removePreviousSchoolFile: false,
    guardianId: "7",
    mobile: "",
    email: "",
    residenceAddress: "",
    emergencyContact: "",
    placeOfBirth: "",
    nationality: "",
    cprNumber: "",
    spokenLanguage: "",
    idCertificate: "",
    healthStatus: "",
    rankInFamily: "1",
    siblingsCount: "0",
    username: "",
    passwordMode: "DEFAULT",
    password: "",
    confirmPassword: "",
    documents: [{ name: "", file: undefined }],
    removeDocumentIds: [],
    ...overrides,
  };
}

async function errorsOf(
  input: StudentInput,
  mode: "create" | "edit" = "create",
) {
  const result = await studentSchema(mode).safeParseAsync(input);
  return result.success ? {} : studentFieldErrors(result.error);
}

describe("studentSchema", () => {
  it("parses a minimal form: trimmed text, numbers, NULLs, no empty rows", async () => {
    const values = await studentSchema("create").parseAsync(form());
    expect(values).toMatchObject({
      admissionNo: "ZZT-001",
      rollNo: 14,
      firstName: "Erica",
      arabicName: null,
      gender: null,
      studentCategoryId: null,
      departmentId: 6,
      classId: 3,
      sectionId: 2,
      shiftId: null,
      guardianId: 7,
      email: null,
      rankInFamily: 1,
      siblingsCount: 0,
      username: null,
      documents: [],
    });
  });

  it("names every missing required field", async () => {
    const errors = await errorsOf(
      form({
        admissionNo: "",
        rollNo: "",
        firstName: "  ",
        lastName: "",
        dateOfBirth: "",
        departmentId: "",
        classId: "",
        sectionId: "",
        admissionDate: "",
        guardianId: "",
        rankInFamily: "",
      }),
    );
    expect(errors).toMatchObject({
      admissionNo: "Admission No is required",
      rollNo: "Roll No is required",
      firstName: "First Name is required",
      lastName: "Last Name is required",
      dateOfBirth: "Date Of Birth is required",
      departmentId: "Department is required",
      classId: "Class is required",
      sectionId: "Section is required",
      admissionDate: "Admission Date is required",
      guardianId: "Guardian is required",
      rankInFamily: "Rank In Family is required",
    });
  });

  it("checks lengths, patterns and ranges", async () => {
    const errors = await errorsOf(
      form({
        admissionNo: "ZZT 001",
        rollNo: "10000",
        firstName: "x".repeat(51),
        arabicName: "x".repeat(101),
        residenceAddress: "x".repeat(256),
        mobile: "12ab",
        email: "not-an-email",
        rankInFamily: "0",
        siblingsCount: "21",
        gender: "OTHER" as StudentInput["gender"],
      }),
    );
    expect(errors).toEqual(
      expect.objectContaining({
        admissionNo: M.admissionNoInvalid,
        rollNo: M.rollNoInvalid,
        firstName: "First Name must be 50 characters or less",
        arabicName: "Arabic Name must be 100 characters or less",
        residenceAddress: "Residence Address must be 255 characters or less",
        mobile: M.phoneInvalid,
        email: M.emailInvalid,
        rankInFamily: M.rankInvalid,
        siblingsCount: M.siblingsInvalid,
        gender: M.choiceInvalid,
      }),
    );
    expect((await errorsOf(form({ rollNo: "0" }))).rollNo).toBe(
      M.rollNoInvalid,
    );
    expect((await errorsOf(form({ rollNo: "1.5" }))).rollNo).toBe(
      M.rollNoInvalid,
    );
  });

  it("keeps dates real, the birth in the past and the admission between", async () => {
    const today = todayAtSchool();
    expect(
      (await errorsOf(form({ dateOfBirth: "2023-02-30" }))).dateOfBirth,
    ).toBe(M.dateInvalid);
    expect((await errorsOf(form({ dateOfBirth: today }))).dateOfBirth).toBe(
      M.dateOfBirthNotPast,
    );
    expect(
      (await errorsOf(form({ dateOfBirth: "1899-12-31" }))).dateOfBirth,
    ).toBe(M.dateOfBirthTooEarly);
    expect(
      (await errorsOf(form({ admissionDate: "2999-01-01" }))).admissionDate,
    ).toBe(M.admissionDateFuture);
    expect(
      (await errorsOf(form({ admissionDate: "2017-01-01" }))).admissionDate,
    ).toBe(M.admissionDateBeforeBirth);
    expect(await errorsOf(form({ admissionDate: today }))).toEqual({});
  });

  it("shows the problems across fields with the others in one go", async () => {
    const errors = await errorsOf(
      form({ firstName: "", admissionDate: "2017-01-01" }),
    );
    expect(Object.keys(errors).sort()).toEqual(["admissionDate", "firstName"]);
  });

  it("checks the account on create only", async () => {
    // Too short to become the username.
    expect((await errorsOf(form({ admissionNo: "Z1" }))).username).toBe(
      M.usernameFromAdmissionNo,
    );
    expect(await errorsOf(form({ admissionNo: "Z1" }), "edit")).toEqual({});
    expect(
      await errorsOf(form({ admissionNo: "Z1", username: "zz.t_1" })),
    ).toEqual({});
    expect((await errorsOf(form({ username: "no spaces" }))).username).toBe(
      M.usernameInvalid,
    );
    expect((await errorsOf(form({ username: "ab" }))).username).toBe(
      M.usernameInvalid,
    );

    expect(await errorsOf(form({ passwordMode: "CUSTOM" }))).toEqual({
      password: "Password is required",
      confirmPassword: "Confirm Password is required",
    });
    expect(
      await errorsOf(
        form({
          passwordMode: "CUSTOM",
          password: "longenough",
          confirmPassword: "longenough",
        }),
      ),
    ).toEqual({
      password: "Password must contain at least one letter and one number",
    });
    expect(
      await errorsOf(
        form({
          passwordMode: "CUSTOM",
          password: "Sunrise2026",
          confirmPassword: "Sunrise2025",
        }),
      ),
    ).toEqual({ confirmPassword: M.passwordsDoNotMatch });
    expect(
      await errorsOf(
        form({ passwordMode: "CUSTOM", password: "x", confirmPassword: "x" }),
        "edit",
      ),
    ).toEqual({});
  });

  it("asks for the missing half of a document row, and ignores empty rows", async () => {
    const pdf = fileOf(PDF, 100, "birth.pdf");
    const errors = await errorsOf(
      form({
        documents: [
          { name: "", file: undefined },
          { name: "", file: pdf },
          { name: "Report card", file: undefined },
          { name: "Birth certificate", file: pdf },
        ],
      }),
    );
    // Rows are counted after the empty first one is dropped.
    expect(errors).toEqual({
      "documents.0.name": M.documentNameRequired,
      "documents.1.file": M.documentFileRequired,
    });
  });

  it("checks each document by content and size", async () => {
    const errors = await errorsOf(
      form({
        documents: [
          { name: "Notes", file: new File(["plain text"], "notes.pdf") },
        ],
      }),
    );
    expect(errors["documents.0.file"]).toBe(
      "Document must be a PDF, DOC, DOCX, JPG or PNG file",
    );
  });

  it("limits one save to 5 new documents and 20 MB of files", async () => {
    const pdf = fileOf(PDF, 100, "a.pdf");
    const six = Array.from({ length: 6 }, (_, i) => ({
      name: `Doc ${i + 1}`,
      file: pdf,
    }));
    expect((await errorsOf(form({ documents: six }))).documents).toBe(
      M.tooManyDocuments,
    );
    const big = fileOf(PDF, 7 * 1024 * 1024, "big.pdf");
    const three = Array.from({ length: 3 }, (_, i) => ({
      name: `Big ${i + 1}`,
      file: big,
    }));
    expect((await errorsOf(form({ documents: three }))).documents).toBe(
      M.filesTooLarge,
    );
  });
});

describe("saveFilesProblem", () => {
  const blob = (size: number) => new Blob([new Uint8Array(size)]);

  it("allows 5 documents and exactly 20 MB", () => {
    expect(saveFilesProblem(5, [blob(SAVE_MAX_BYTES)])).toBeNull();
  });

  it("refuses a sixth document first, then the size", () => {
    expect(saveFilesProblem(6, [blob(SAVE_MAX_BYTES + 1)])).toBe(
      M.tooManyDocuments,
    );
    expect(saveFilesProblem(1, [blob(SAVE_MAX_BYTES), blob(1), null])).toBe(
      M.filesTooLarge,
    );
  });
});

describe("usernames and login emails", () => {
  it("uses the typed username or the Admission No, in lower case", () => {
    expect(usernameFor(null, "ZZT-001")).toEqual({
      username: "zzt-001",
      displayUsername: "ZZT-001",
    });
    expect(usernameFor("Erica.F", "ZZT-001")).toEqual({
      username: "erica.f",
      displayUsername: "Erica.F",
    });
  });

  it("signs in with the student's email, or a reserved placeholder", () => {
    expect(loginEmailOf("erica@school.test", "zzt-001")).toBe(
      "erica@school.test",
    );
    expect(loginEmailOf(null, "zzt-001")).toBe("zzt-001@students.invalid");
    expect(placeholderEmail("a.b")).toBe("a.b@students.invalid");
  });

  it("names the class and section a roll number is taken in", () => {
    expect(rollNoTaken(14, "Three", "B")).toBe(
      "Roll No 14 is already used in Three (B)",
    );
  });
});

describe("choiceProblems", () => {
  const choices: StudentChoices = {
    classes: [{ id: 3, sections: [{ id: 2 }, { id: 4 }] }],
    shiftIds: new Set([1]),
    categoryIds: new Set([5]),
    departmentIds: new Set([6]),
    guardianIds: new Set([7]),
  };
  const ok = {
    departmentId: 6,
    classId: 3,
    sectionId: 2,
    shiftId: null,
    studentCategoryId: null,
    guardianId: 7,
  };

  it("accepts offered choices, and no shift or category", () => {
    expect(choiceProblems(ok, choices)).toEqual({});
    expect(
      choiceProblems({ ...ok, shiftId: 1, studentCategoryId: 5 }, choices),
    ).toEqual({});
  });

  it("refuses what is no longer offered", () => {
    expect(choiceProblems({ ...ok, classId: 9 }, choices)).toEqual({
      classId: M.classGone,
    });
    expect(choiceProblems({ ...ok, sectionId: 9 }, choices)).toEqual({
      sectionId: M.sectionGone,
    });
    expect(
      choiceProblems(
        {
          ...ok,
          departmentId: 8,
          shiftId: 2,
          studentCategoryId: 6,
          guardianId: 8,
        },
        choices,
      ),
    ).toEqual({
      departmentId: M.departmentGone,
      shiftId: M.shiftGone,
      studentCategoryId: M.categoryGone,
      guardianId: M.guardianGone,
    });
  });

  it("refuses an inactive department for a new student, but keeps the student's saved one", () => {
    // Department 9 has become inactive. A new student is offered the active
    // ones only; an edit also gets the student's own (activeOrKept).
    expect(activeOrKept(null)).toEqual({ status: "ACTIVE" });
    expect(activeOrKept(9)).toEqual({
      OR: [{ status: "ACTIVE" }, { id: 9 }],
    });
    const forNew = { ...choices, departmentIds: new Set([6]) };
    const forEdit = { ...choices, departmentIds: new Set([6, 9]) };
    expect(choiceProblems({ ...ok, departmentId: 9 }, forNew)).toEqual({
      departmentId: M.departmentGone,
    });
    expect(choiceProblems({ ...ok, departmentId: 9 }, forEdit)).toEqual({});
  });
});

describe("toStudentFormData and studentInputFrom", () => {
  it("round-trips the parsed form, files and document rows included", async () => {
    const image = fileOf(PNG, 64, "me.png");
    const pdf = fileOf(PDF, 64, "birth.pdf");
    const values = await studentSchema("edit").parseAsync(
      form({
        image,
        attendedPreviously: true,
        previousSchoolInfo: "Old school",
        previousSchoolFile: pdf,
        documents: [{ name: "Birth certificate", file: pdf }],
        removeDocumentIds: [4, 9],
        removeImage: true,
      }),
    );
    const data = toStudentFormData(values);
    expect(data.get("documents.0.name")).toBe("Birth certificate");
    expect(data.get("documents.0.file")).toBeInstanceOf(File);
    expect(data.getAll("removeDocumentIds")).toEqual(["4", "9"]);

    const again = await studentSchema("edit").parseAsync(
      studentInputFrom(data),
    );
    expect(again).toMatchObject({
      rollNo: 14,
      removeImage: true,
      attendedPreviously: true,
      previousSchoolInfo: "Old school",
      removeDocumentIds: [4, 9],
      documents: [{ name: "Birth certificate" }],
    });
    expect(again.image).toBeInstanceOf(File);
  });

  it("sends nothing about a previous school when unticked", async () => {
    const values = await studentSchema("edit").parseAsync(
      form({
        attendedPreviously: false,
        previousSchoolInfo: "Old school",
        previousSchoolFile: fileOf(PDF, 64, "old.pdf"),
      }),
    );
    const data = toStudentFormData(values);
    expect(data.has("previousSchoolInfo")).toBe(false);
    expect(data.has("previousSchoolFile")).toBe(false);
    expect(data.get("attendedPreviously")).toBe("false");
  });

  it("reads only the form's own fields, and bad ids as numbers to refuse", async () => {
    const data = new FormData();
    data.append("role", "admin");
    data.append("removeDocumentIds", "abc");
    const input = studentInputFrom(data);
    expect(input).not.toHaveProperty("role");
    expect(input.removeDocumentIds).toEqual([NaN]);
    const result = await studentSchema("edit").safeParseAsync(input);
    expect(result.success).toBe(false);
  });
});

describe("parseStudentFilter and rollNoOf", () => {
  it("reads the class, the section within it, and the keyword's words", () => {
    expect(
      parseStudentFilter({ class: "3", section: "2", q: "  Erica   Foster " }),
    ).toEqual({
      classId: 3,
      sectionId: 2,
      departmentId: null,
      words: ["Erica", "Foster"],
    });
  });

  it("reads the department, alone or with the class and the keyword", () => {
    expect(parseStudentFilter({ department: "6" })).toMatchObject({
      classId: null,
      departmentId: 6,
    });
    expect(
      parseStudentFilter({ department: "6", class: "3", section: "2", q: "x" }),
    ).toEqual({ classId: 3, sectionId: 2, departmentId: 6, words: ["x"] });
    for (const department of ["abc", "0", "-1", "1.5", ""]) {
      expect(parseStudentFilter({ department }).departmentId).toBeNull();
    }
    expect(
      parseStudentFilter({ department: ["x", "6"] }).departmentId,
    ).toBeNull();
  });

  it("ignores a section without a class, and odd values", () => {
    expect(parseStudentFilter({ section: "2" })).toEqual({
      classId: null,
      sectionId: null,
      departmentId: null,
      words: [],
    });
    expect(
      parseStudentFilter({ class: ["x", "3"], section: "-1", q: ["a b", "c"] }),
    ).toEqual({
      classId: null,
      sectionId: null,
      departmentId: null,
      words: ["a", "b"],
    });
  });

  it("searches five words at most", () => {
    expect(parseStudentFilter({ q: "a b c d e f g" }).words).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  it("takes a word of 1 to 4 digits as a possible roll number", () => {
    expect(rollNoOf("14")).toBe(14);
    expect(rollNoOf("9999")).toBe(9999);
    expect(rollNoOf("0")).toBeNull();
    expect(rollNoOf("10000")).toBeNull();
    expect(rollNoOf("ZZT-001")).toBeNull();
  });
});

describe("the details page's tabs", () => {
  it("opens the tab named in ?tab=", () => {
    for (const tab of DETAILS_TABS) {
      expect(parseDetailsTab({ tab: tab.key })).toBe(tab.key);
    }
  });

  it("opens Profile when ?tab= is missing or unknown", () => {
    expect(parseDetailsTab({})).toBe("profile");
    expect(parseDetailsTab({ tab: "siblings" })).toBe("profile");
    expect(parseDetailsTab({ tab: "Guardian" })).toBe("profile");
    expect(parseDetailsTab({ tab: ["fees", "leave"] })).toBe("fees");
  });

  it("lists the design's tabs without Siblings", () => {
    expect(DETAILS_TABS.map((tab) => tab.label)).toEqual([
      "Profile",
      "Guardian",
      "Fees",
      "Result",
      "Exam",
      "Attendance",
      "Leave",
    ]);
  });

  it("labels the class and section as the Class Section card shows them", () => {
    expect(classSectionLabel({ className: "Three", sectionName: "B" })).toBe(
      "Three - (B)",
    );
    expect(classSectionLabel(null)).toBe("Not enrolled");
  });
});
