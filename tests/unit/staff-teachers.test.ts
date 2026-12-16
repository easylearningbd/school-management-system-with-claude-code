// Who the teacher dropdowns offer (Department ▸ Select Manager, Subject
// Assign) once staff can be inactive (A-48, BR-P6): teachers without a
// staff row or with an active one, plus the ones a record already has.
import { describe, expect, it } from "vitest";
import {
  isOfferedTeacher,
  offeredTeachers,
  STAFF_ROLE,
} from "@/features/staff/teachers";

describe("offeredTeachers", () => {
  it("asks for teachers without a staff row or with an active one", () => {
    expect(offeredTeachers()).toEqual({
      role: "teacher",
      OR: [{ staff: { is: null } }, { staff: { is: { status: "ACTIVE" } } }],
    });
  });

  it("adds the ones the edited record already has", () => {
    expect(offeredTeachers(["u-1", "u-2"])).toEqual({
      role: "teacher",
      OR: [
        { staff: { is: null } },
        { staff: { is: { status: "ACTIVE" } } },
        { id: { in: ["u-1", "u-2"] } },
      ],
    });
  });
});

describe("isOfferedTeacher", () => {
  it("takes a teacher with no staff row or an active one", () => {
    expect(STAFF_ROLE).toBe("teacher");
    for (const staffStatus of [null, "ACTIVE"] as const) {
      expect(isOfferedTeacher({ role: "teacher", staffStatus }, false)).toBe(
        true,
      );
    }
  });

  it("refuses inactive staff unless the record already has them", () => {
    const inactive = { role: "teacher", staffStatus: "INACTIVE" } as const;
    expect(isOfferedTeacher(inactive, false)).toBe(false);
    expect(isOfferedTeacher(inactive, true)).toBe(true);
  });

  it("refuses other roles and unknown users, kept or not", () => {
    for (const kept of [false, true]) {
      expect(isOfferedTeacher({ role: "admin", staffStatus: null }, kept)).toBe(
        false,
      );
      expect(
        isOfferedTeacher({ role: "student", staffStatus: null }, kept),
      ).toBe(false);
      expect(isOfferedTeacher(null, kept)).toBe(false);
      expect(isOfferedTeacher(undefined, kept)).toBe(false);
    }
  });
});
