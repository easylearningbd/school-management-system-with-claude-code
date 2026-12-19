// P-03 Online Admission's schema (BR-O1): every required field's message,
// the email, the date of birth (today refused, yesterday accepted),
// Previous School Name only when "Yes" is ticked, Document Name and the
// document together, the phone rule, the files' checks, and the FormData
// round trip from the form to the action.
import { describe, expect, it } from "vitest";
import { ADMISSION_MESSAGES as M } from "@/features/admission/rules";
import {
  admissionInputFrom,
  admissionSchema,
  toAdmissionFormData,
} from "@/features/admission/schemas";
import { todayAtSchool } from "@/lib/format";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = new TextEncoder().encode("%PDF-1.4\n");

const png = (name = "photo.png", size = PNG.length) => {
  const bytes = new Uint8Array(size);
  bytes.set(PNG);
  return new File([bytes], name, { type: "image/png" });
};
const pdf = (name = "birth.pdf") =>
  new File([PDF], name, { type: "application/pdf" });

/** The day before a "YYYY-MM-DD". */
function dayBefore(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const VALID = {
  firstName: " ZZ Test ",
  lastName: "Student",
  email: "Parent@Example.COM",
  dateOfBirth: "2019-05-14",
  sessionId: "1",
  classId: "3",
  sectionId: "4",
  shiftId: "",
  gender: "MALE",
  religion: "Islam",
  attendedPreviously: "false",
  guardianName: "ZZ Guardian",
  guardianPhone: "+880 1711-204518",
};

async function errorsOf(
  input: Record<string, unknown>,
): Promise<Record<string, string>> {
  const result = await admissionSchema.safeParseAsync(input);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

describe("admissionSchema (P-03)", () => {
  it("names every empty required field at once", async () => {
    expect(
      await errorsOf({
        firstName: "",
        lastName: "",
        email: "",
        dateOfBirth: "",
        sessionId: "",
        classId: "",
        sectionId: "",
        gender: "",
        religion: "",
        guardianName: "",
        guardianPhone: "",
      }),
    ).toEqual({
      firstName: "First Name is required",
      lastName: "Last Name is required",
      email: M.emailInvalid,
      dateOfBirth: M.dateOfBirthRequired,
      sessionId: M.selectSession,
      classId: M.selectClass,
      sectionId: M.selectSection,
      gender: M.selectGender,
      religion: M.selectReligion,
      guardianName: "Guardian Name is required",
      guardianPhone: M.phoneInvalid,
    });
  });

  it("trims text, lower-cases the email and leaves optional fields NULL", async () => {
    const values = await admissionSchema.parseAsync(VALID);
    expect(values).toMatchObject({
      firstName: "ZZ Test",
      email: "parent@example.com",
      sessionId: 1,
      classId: 3,
      sectionId: 4,
      shiftId: null,
      attendedPreviously: false,
      previousSchoolName: null,
      placeOfBirth: null,
      fatherPhone: null,
      documentName: null,
    });
  });

  it("refuses a wrong email and over-long text", async () => {
    expect(await errorsOf({ ...VALID, email: "parent@" })).toEqual({
      email: M.emailInvalid,
    });
    expect(await errorsOf({ ...VALID, firstName: "a".repeat(51) })).toEqual({
      firstName: "First Name must be 50 characters or less",
    });
  });

  it("refuses today as the date of birth and accepts yesterday", async () => {
    const today = todayAtSchool();
    expect(await errorsOf({ ...VALID, dateOfBirth: today })).toEqual({
      dateOfBirth: M.dateOfBirthNotPast,
    });
    expect(await errorsOf({ ...VALID, dateOfBirth: dayBefore(today) })).toEqual(
      {},
    );
    expect(await errorsOf({ ...VALID, dateOfBirth: "2019-02-30" })).toEqual({
      dateOfBirth: M.dateInvalid,
    });
  });

  it("needs Previous School Name only when Yes is ticked", async () => {
    expect(await errorsOf({ ...VALID, attendedPreviously: "true" })).toEqual({
      previousSchoolName: "Previous School Name is required",
    });
    const ticked = await admissionSchema.parseAsync({
      ...VALID,
      attendedPreviously: true,
      previousSchoolName: " Green Field School ",
    });
    expect(ticked.previousSchoolName).toBe("Green Field School");
    // Unticked: a name typed before is not kept.
    const unticked = await admissionSchema.parseAsync({
      ...VALID,
      attendedPreviously: false,
      previousSchoolName: "Green Field School",
    });
    expect(unticked.previousSchoolName).toBeNull();
  });

  it("takes Document Name and the document together or not at all", async () => {
    expect(
      await errorsOf({ ...VALID, documentName: "Birth certificate" }),
    ).toEqual({ document: M.documentFileRequired });
    expect(await errorsOf({ ...VALID, document: pdf() })).toEqual({
      documentName: M.documentNameRequired,
    });
    expect(
      await errorsOf({
        ...VALID,
        documentName: "Birth certificate",
        document: pdf(),
      }),
    ).toEqual({});
  });

  it("checks the phone numbers", async () => {
    expect(await errorsOf({ ...VALID, guardianPhone: "12ab" })).toEqual({
      guardianPhone: M.phoneInvalid,
    });
    expect(
      await errorsOf({ ...VALID, fatherPhone: "123", motherPhone: "x" }),
    ).toEqual({ fatherPhone: M.phoneInvalid, motherPhone: M.phoneInvalid });
    expect(
      await errorsOf({ ...VALID, fatherPhone: "01711204518", motherPhone: "" }),
    ).toEqual({});
  });

  it("checks the files by content and size", async () => {
    const text = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(
      await errorsOf({ ...VALID, documentName: "Notes", document: text }),
    ).toEqual({ document: "Document must be a PDF, JPG or PNG file" });
    const word = new File(
      [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
      "form.doc",
    );
    expect(
      await errorsOf({ ...VALID, documentName: "Form", document: word }),
    ).toEqual({ document: "Document must be a PDF, JPG or PNG file" });
    expect(
      await errorsOf({
        ...VALID,
        studentImage: png("big.png", 3 * 1024 * 1024),
      }),
    ).toEqual({ studentImage: "Image must be 2 MB or smaller" });
    expect(
      await errorsOf({ ...VALID, guardianImage: text, fatherImage: png() }),
    ).toEqual({ guardianImage: "Image must be a JPG, PNG or WEBP file" });
  });

  it("refuses a gender or religion not on the list", async () => {
    expect(
      await errorsOf({ ...VALID, gender: "OTHER", religion: "Jedi" }),
    ).toEqual({ gender: M.selectGender, religion: M.selectReligion });
  });

  it("parses the same values again from the FormData the form sends", async () => {
    const values = await admissionSchema.parseAsync({
      ...VALID,
      shiftId: "2",
      attendedPreviously: true,
      previousSchoolName: "Green Field School",
      documentName: "Birth certificate",
      document: pdf(),
      studentImage: png(),
    });
    const data = toAdmissionFormData(values);
    // Unknown fields are not read.
    data.append("status", "APPROVED");
    const again = await admissionSchema.parseAsync(admissionInputFrom(data));
    const { document, studentImage, ...rest } = again;
    const {
      document: sentDocument,
      studentImage: sentImage,
      ...sentRest
    } = values;
    expect(rest).toEqual(sentRest);
    expect(document?.name).toBe(sentDocument?.name);
    expect(studentImage?.name).toBe(sentImage?.name);
    expect(again).not.toHaveProperty("status");
  });
});
