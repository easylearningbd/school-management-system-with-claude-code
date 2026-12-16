// A-48 Create / Edit Staff (Staff Add 2.png): the form's rules, as the same
// schema runs them in the browser and in the server action; and the Staff
// list's filters (A-47). Pure: no database.
import { describe, expect, it } from "vitest";
import {
  cantDelete,
  fullName,
  parseStaffFilter,
  parseUserId,
  phoneWordDigits,
  salaryProblem,
  saveFilesProblem,
  splitName,
  STAFF_MESSAGES as M,
} from "@/features/staff/staff/rules";
import {
  staffFieldErrors,
  staffInputFrom,
  staffSchema,
  toStaffFormData,
  type StaffInput,
} from "@/features/staff/staff/schemas";
import type { FieldErrors } from "@/lib/action-result";
import { SAVE_MAX_BYTES } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];

function fileOf(head: number[], size: number, name: string): File {
  const bytes = new Uint8Array(Math.max(size, head.length));
  bytes.set(head);
  return new File([bytes], name);
}

/** A valid form with only the required fields, as the browser fills it in. */
function form(overrides: Partial<StaffInput> = {}): StaffInput {
  return {
    staffCode: "ZZS-001",
    role: "TEACHER",
    designationId: "1",
    departmentId: "2",
    firstName: " Samuel ",
    lastName: "",
    fatherName: "",
    motherName: "",
    gender: "MALE",
    dateOfBirth: "1990-04-04",
    joiningDate: "",
    maritalStatus: "UNMARRIED",
    status: "ACTIVE",
    image: undefined,
    removeImage: false,
    email: " ZZ.Staff1@School.TEST ",
    phone: "+1 (617) 555-0113",
    emergencyContact: "",
    basicSalary: "12500",
    currentAddress: "",
    permanentAddress: "",
    passwordMode: "DEFAULT",
    password: "",
    confirmPassword: "",
    documents: [],
    removeDocumentIds: [],
    ...overrides,
  };
}

async function errorsOf(
  input: StaffInput,
  mode: "create" | "edit" = "create",
): Promise<FieldErrors> {
  const result = await staffSchema(mode).safeParseAsync(input);
  return result.success ? {} : staffFieldErrors(result.error);
}

describe("staffSchema: the required fields", () => {
  it("parses a minimal form: trimmed text, lower-case email, NULLs", async () => {
    const values = await staffSchema("create").parseAsync(form());
    expect(values).toMatchObject({
      staffCode: "ZZS-001",
      role: "TEACHER",
      designationId: 1,
      departmentId: 2,
      firstName: "Samuel",
      lastName: null,
      fatherName: null,
      motherName: null,
      gender: "MALE",
      joiningDate: null,
      maritalStatus: "UNMARRIED",
      email: "zz.staff1@school.test",
      phone: "+1 (617) 555-0113",
      emergencyContact: null,
      basicSalary: "12500",
      currentAddress: null,
      permanentAddress: null,
      documents: [],
    });
  });

  it("names every missing required field", async () => {
    const errors = await errorsOf(
      form({
        staffCode: " ",
        role: "",
        designationId: "",
        departmentId: "",
        firstName: "  ",
        gender: "",
        dateOfBirth: "",
        email: "",
        phone: "",
        basicSalary: "",
      }),
    );
    expect(errors).toEqual({
      staffCode: "Staff Id is required",
      role: "Role is required",
      designationId: "Designation is required",
      departmentId: "Department is required",
      firstName: "First Name is required",
      gender: "Gender is required",
      dateOfBirth: "Date Of Birth is required",
      email: "Email is required",
      phone: "Phone is required",
      basicSalary: "Basic Salary is required",
    });
  });

  it("requires a status", async () => {
    // A hand-made request; the form always sends one.
    const input = { ...form() } as Record<string, unknown>;
    delete input.status;
    const result = await staffSchema("create").safeParseAsync(input);
    expect(result.success ? {} : staffFieldErrors(result.error)).toMatchObject({
      status: "Status is required",
    });
  });
});

describe("staffSchema: lengths and formats", () => {
  it("Staff Id: 1-20 letters, digits and hyphens", async () => {
    expect(await errorsOf(form({ staffCode: "A".repeat(20) }))).toEqual({});
    expect(await errorsOf(form({ staffCode: "A".repeat(21) }))).toEqual({
      staffCode: "Staff Id must be 20 characters or less",
    });
    for (const code of ["ZZ S", "ZZ_S", "ZZ/1", "Ünï"]) {
      expect(await errorsOf(form({ staffCode: code }))).toEqual({
        staffCode: M.staffCodeInvalid,
      });
    }
  });

  it.each([
    ["firstName", 50, "First Name"],
    ["lastName", 50, "Last Name"],
    ["fatherName", 100, "Father Name"],
    ["motherName", 100, "Mother Name"],
    ["currentAddress", 255, "Current Address"],
    ["permanentAddress", 255, "Permanent Address"],
  ] as const)("%s: up to %i characters", async (field, max, label) => {
    expect(await errorsOf(form({ [field]: "a".repeat(max) }))).toEqual({});
    expect(await errorsOf(form({ [field]: "a".repeat(max + 1) }))).toEqual({
      [field]: `${label} must be ${max} characters or less`,
    });
  });

  it("Email: a valid address", async () => {
    expect(await errorsOf(form({ email: "not-an-email" }))).toEqual({
      email: M.emailInvalid,
    });
    expect(await errorsOf(form({ email: `${"a".repeat(251)}@b.co` }))).toEqual({
      email: "Email must be 255 characters or less",
    });
  });

  it("Phone and Emergency Contact: a phone number", async () => {
    for (const phone of ["abc", "12345", "+1 555 0100 ext 9"]) {
      expect(await errorsOf(form({ phone }))).toEqual({
        phone: M.phoneInvalid,
      });
      expect(await errorsOf(form({ emergencyContact: phone }))).toEqual({
        emergencyContact: M.phoneInvalid,
      });
    }
    expect(
      await errorsOf(form({ emergencyContact: "(617) 555-0199" })),
    ).toEqual({});
  });

  it("Gender, Roles and Marital Status: only their choices", async () => {
    // Hand-made requests: the selects offer only these values.
    const odd = { gender: "OTHER", maritalStatus: "WIDOWED" } as unknown;
    expect(await errorsOf(form(odd as Partial<StaffInput>))).toEqual({
      gender: "Gender is required",
      maritalStatus: M.choiceInvalid,
    });
    expect(await errorsOf(form({ maritalStatus: "MARRIED" }))).toEqual({});
  });
});

describe("staffSchema: dates", () => {
  it("Date Of Birth: a real day in the past, after 1900", async () => {
    expect(await errorsOf(form({ dateOfBirth: "1990-02-30" }))).toEqual({
      dateOfBirth: M.dateInvalid,
    });
    expect(await errorsOf(form({ dateOfBirth: todayAtSchool() }))).toEqual({
      dateOfBirth: M.dateOfBirthNotPast,
    });
    expect(await errorsOf(form({ dateOfBirth: "1900-01-01" }))).toEqual({
      dateOfBirth: M.dateOfBirthTooEarly,
    });
  });

  it("Joining Date: optional, after the Date Of Birth", async () => {
    expect(await errorsOf(form({ joiningDate: "2015-08-01" }))).toEqual({});
    expect(await errorsOf(form({ joiningDate: "1990-04-04" }))).toEqual({
      joiningDate: M.joiningBeforeBirth,
    });
    expect(await errorsOf(form({ joiningDate: "1989-12-31" }))).toEqual({
      joiningDate: M.joiningBeforeBirth,
    });
    expect(await errorsOf(form({ joiningDate: "2015-13-01" }))).toEqual({
      joiningDate: M.dateInvalid,
    });
  });
});

describe("Basic Salary (BR-P7)", () => {
  it.each([
    ["0", null],
    ["12500", null],
    ["12500.5", null],
    ["12500.50", null],
    ["9999999999.99", null],
    ["-1", M.salaryNegative],
    ["-0.5", M.salaryNegative],
    ["12.345", M.salaryDecimals],
    ["10000000000", M.salaryTooLarge],
    ["abc", M.salaryInvalid],
    ["1,000", M.salaryInvalid],
    ["1e5", M.salaryInvalid],
    ["", "Basic Salary is required"],
  ])("%j → %j", (value, message) => {
    expect(salaryProblem(value)).toBe(message);
  });

  it("says the messages the brief gives", () => {
    expect(M.salaryNegative).toBe("Basic Salary must be 0 or more");
  });

  it("is kept as text, so no float holds the amount", async () => {
    const values = await staffSchema("create").parseAsync(
      form({ basicSalary: " 0.10 " }),
    );
    expect(values.basicSalary).toBe("0.10");
  });
});

describe("Account Information (create only)", () => {
  it("Default Password needs nothing more", async () => {
    expect(await errorsOf(form({ passwordMode: "DEFAULT" }))).toEqual({});
  });

  it("Custom Password: required, the policy, and a match", async () => {
    expect(await errorsOf(form({ passwordMode: "CUSTOM" }))).toEqual({
      password: "Password is required",
      confirmPassword: "Confirm Password is required",
    });
    expect(
      await errorsOf(
        form({
          passwordMode: "CUSTOM",
          password: "short1",
          confirmPassword: "short1",
        }),
      ),
    ).toEqual({ password: "Password must be at least 8 characters" });
    expect(
      await errorsOf(
        form({
          passwordMode: "CUSTOM",
          password: "Teacher-2026",
          confirmPassword: "Teacher-2027",
        }),
      ),
    ).toEqual({ confirmPassword: "Passwords do not match" });
  });

  it("is not checked on edit", async () => {
    expect(await errorsOf(form({ passwordMode: "CUSTOM" }), "edit")).toEqual(
      {},
    );
  });
});

describe("Upload Documents (BR-G5)", () => {
  const pdf = () => fileOf(PDF, 100, "cv.pdf");

  it("a row needs a name and a file; an empty row is left out", async () => {
    expect(
      await errorsOf(
        form({
          documents: [
            { name: "", file: pdf() },
            { name: "CV", file: undefined },
            { name: "", file: undefined },
          ],
        }),
      ),
    ).toEqual({
      "documents.0.name": M.documentNameRequired,
      "documents.1.file": M.documentFileRequired,
    });
  });

  it("at most 5 new documents and 20 MB in one save", () => {
    expect(saveFilesProblem(6, [])).toBe(M.tooManyDocuments);
    expect(saveFilesProblem(5, [])).toBeNull();
    expect(
      saveFilesProblem(1, [new Blob([new Uint8Array(SAVE_MAX_BYTES + 1)])]),
    ).toBe(M.filesTooLarge);
  });
});

describe("the form's FormData", () => {
  it("never takes the role from the request: always Teacher (BR-P7)", async () => {
    const values = await staffSchema("create").parseAsync(form());
    const data = toStaffFormData(values);
    data.set("role", "ADMIN");
    const input = staffInputFrom(data);
    expect(input.role).toBe("TEACHER");
    const parsed = await staffSchema("create").parseAsync(input);
    expect(parsed.role).toBe("TEACHER");
  });

  it("goes there and back with document rows and removed ids", async () => {
    const file = fileOf(PDF, 100, "cv.pdf");
    const values = await staffSchema("edit").parseAsync(
      form({
        documents: [{ name: "CV", file }],
        removeDocumentIds: [4, 9],
        removeImage: true,
      }),
    );
    const again = await staffSchema("edit").parseAsync(
      staffInputFrom(toStaffFormData(values)),
    );
    expect(again).toMatchObject({
      staffCode: "ZZS-001",
      removeImage: true,
      removeDocumentIds: [4, 9],
      documents: [{ name: "CV" }],
    });
  });
});

describe("staff rules", () => {
  it("names a staff member with or without a last name", () => {
    expect(fullName({ firstName: "Samuel", lastName: "Turner" })).toBe(
      "Samuel Turner",
    );
    expect(fullName({ firstName: "Samuel", lastName: null })).toBe("Samuel");
  });

  it("splits a seeded teacher's name for the first edit", () => {
    expect(splitName("Teacher One")).toEqual({
      firstName: "Teacher",
      lastName: "One",
    });
    expect(splitName(" Mary  Ann Smith ")).toEqual({
      firstName: "Mary",
      lastName: "Ann Smith",
    });
    expect(splitName("Plato")).toEqual({ firstName: "Plato", lastName: "" });
  });

  it("says why a delete is refused", () => {
    expect(cantDelete("Samuel Turner", "subjectAssign")).toBe(
      "Samuel Turner can't be deleted because they are assigned in Subject Assign. Set them Inactive instead.",
    );
    expect(cantDelete("Samuel Turner", "manager")).toBe(
      "Samuel Turner can't be deleted because they manage a department. Set them Inactive instead.",
    );
    expect(cantDelete("Samuel Turner", "files")).toBe(
      "Samuel Turner can't be deleted because they uploaded files. Set them Inactive instead.",
    );
    expect(M.linkedRecords).toBe(
      "This staff member has linked records and can't be deleted. Set them Inactive instead.",
    );
  });

  it("takes only user ids that can be Better Auth's", () => {
    expect(parseUserId("Ab3dEf9hIj0kLm2nOp4qRs6tUv8wXy1z")).toBe(
      "Ab3dEf9hIj0kLm2nOp4qRs6tUv8wXy1z",
    );
    for (const value of ["", "a b", "../x", "x".repeat(192), 7, null]) {
      expect(parseUserId(value)).toBeNull();
    }
  });
});

describe("the Staff list's filters (A-47)", () => {
  it("reads role, department, designation and the search's words", () => {
    expect(
      parseStaffFilter({
        role: "teacher",
        department: "2",
        designation: "5",
        q: "  samuel   555-0113 ",
      }),
    ).toEqual({
      role: "teacher",
      departmentId: 2,
      designationId: 5,
      words: ["samuel", "555-0113"],
    });
  });

  it("ignores odd values", () => {
    expect(
      parseStaffFilter({
        role: "admin",
        department: "abc",
        designation: "-1",
        q: ["", "x"],
      }),
    ).toEqual({
      role: null,
      departmentId: null,
      designationId: null,
      words: [],
    });
  });

  it("searches phones by their digits when a word is written like one", () => {
    expect(phoneWordDigits("555-0113")).toBe("5550113");
    expect(phoneWordDigits("(617)")).toBe("617");
    expect(phoneWordDigits("samuel")).toBeNull();
    expect(phoneWordDigits("teacher13")).toBeNull();
  });
});
