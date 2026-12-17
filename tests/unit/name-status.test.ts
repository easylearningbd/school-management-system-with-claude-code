import { describe, expect, it } from "vitest";
import type * as z from "zod";
import {
  findDuplicateName,
  isSameName,
  nameStatusMessages,
  withArticle,
  nameStatusSchema,
  normalizeName,
} from "@/lib/name-status";
import { recordIdSchema, recordIdsSchema } from "@/lib/record";

function messages(result: z.ZodSafeParseResult<unknown>): string[] {
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

describe("normalizeName (BR-G1)", () => {
  it("trims the ends", () => {
    expect(normalizeName("  One  ")).toBe("One");
  });

  it("turns every run of whitespace into one space", () => {
    expect(normalizeName("Class   One")).toBe("Class One");
    expect(normalizeName("Class\t\tOne\nA")).toBe("Class One A");
    // A non-breaking space, as pasted from a document.
    expect(normalizeName("Class  One")).toBe("Class One");
  });

  it("keeps the case as typed", () => {
    expect(normalizeName(" tWo ")).toBe("tWo");
  });

  it("leaves nothing of a name made of spaces", () => {
    expect(normalizeName(" \t ")).toBe("");
  });
});

describe("nameStatusSchema", () => {
  it("accepts a name and a status, and saves the normalized name", () => {
    const result = nameStatusSchema.safeParse({
      name: "  ZZ   Test  A ",
      status: "INACTIVE",
    });
    expect(result.success && result.data).toEqual({
      name: "ZZ Test A",
      status: "INACTIVE",
    });
  });

  it("requires a name", () => {
    for (const name of ["", "   ", "\t\n", undefined]) {
      const result = nameStatusSchema.safeParse({ name, status: "ACTIVE" });
      expect(messages(result)).toEqual(["Name is required"]);
    }
  });

  it("allows 100 characters and refuses 101", () => {
    const ok = nameStatusSchema.safeParse({
      name: "a".repeat(100),
      status: "ACTIVE",
    });
    expect(ok.success).toBe(true);
    const tooLong = nameStatusSchema.safeParse({
      name: "a".repeat(101),
      status: "ACTIVE",
    });
    expect(messages(tooLong)).toEqual(["Name must be 100 characters or less"]);
  });

  it("counts the length after trimming and collapsing spaces", () => {
    const padded = ` ${"a".repeat(50)}      ${"b".repeat(49)}  `;
    const result = nameStatusSchema.safeParse({
      name: padded,
      status: "ACTIVE",
    });
    expect(result.success && result.data.name).toHaveLength(100);
  });

  it("requires Active or Inactive", () => {
    for (const status of [undefined, "", "active", "DELETED", 1]) {
      const result = nameStatusSchema.safeParse({ name: "One", status });
      expect(messages(result)).toEqual(["Status is required"]);
    }
  });
});

describe("duplicate names ignore case and spacing (BR-G1)", () => {
  const records = [
    { id: 1, name: "One" },
    { id: 2, name: "ZZ Test A" },
  ];

  it("treats case and extra spaces as the same name", () => {
    expect(isSameName("one", "One")).toBe(true);
    expect(isSameName("ONE", "One")).toBe(true);
    expect(isSameName(" One ", "One")).toBe(true);
    expect(isSameName("zz test a", "ZZ Test A")).toBe(true);
    expect(isSameName("ZZ  Test   A", "ZZ Test A")).toBe(true);
  });

  it("does not match different names", () => {
    expect(isSameName("One", "Onee")).toBe(false);
    expect(isSameName("ZZ Test A", "ZZ TestA")).toBe(false);
  });

  it("finds the record that already has the name", () => {
    expect(findDuplicateName("zz test a", records)).toEqual(records[1]);
    expect(findDuplicateName("Two", records)).toBeUndefined();
  });

  it("on update, does not count the record being saved", () => {
    expect(findDuplicateName("ONE", records, 1)).toBeUndefined();
    expect(findDuplicateName("one", records, 2)).toEqual(records[0]);
  });
});

describe("record ids from the client", () => {
  it("accepts positive whole numbers only", () => {
    expect(recordIdSchema.safeParse(7).success).toBe(true);
    for (const id of [0, -1, 1.5, "7", null, 2_147_483_648]) {
      expect(recordIdSchema.safeParse(id).success).toBe(false);
    }
  });

  it("takes 1 to 100 ids for a bulk delete, without repeats", () => {
    const result = recordIdsSchema.safeParse([3, 1, 3]);
    expect(result.success && result.data).toEqual([3, 1]);
    expect(recordIdsSchema.safeParse([]).success).toBe(false);
    const ids = Array.from({ length: 101 }, (_, i) => i + 1);
    expect(recordIdsSchema.safeParse(ids).success).toBe(false);
  });
});

describe("nameStatusMessages", () => {
  const m = nameStatusMessages({
    singular: "class",
    plural: "classes",
    title: "Class",
  });

  it("names the record in every message", () => {
    expect(m.addTitle).toBe("Add Class");
    expect(m.editTitle).toBe("Edit Class");
    expect(m.duplicate).toBe("A class with this name already exists");
    expect(m.created).toBe("Class created successfully");
    expect(m.updated).toBe("Class updated successfully");
    expect(m.deleted).toBe("Class deleted successfully");
    expect(m.notFound).toBe("This class no longer exists");
    expect(m.confirmDelete).toBe("Delete this class?");
    expect(m.cannotUndo).toBe("This cannot be undone.");
  });

  it("says “An” before a noun that starts with a vowel", () => {
    const exam = nameStatusMessages({
      singular: "exam type",
      plural: "exam types",
      title: "Exam Type",
    });
    expect(exam.duplicate).toBe("An exam type with this name already exists");
    expect(withArticle("designation")).toBe("A designation");
    expect(withArticle("Exam type")).toBe("An Exam type");
  });

  it("counts bulk deletes in singular and plural", () => {
    expect(m.deletedMany(3)).toBe("3 classes deleted successfully");
    expect(m.deletedMany(1)).toBe("1 class deleted successfully");
    expect(m.deleteSelected(2)).toBe("Delete Selected (2)");
    expect(m.confirmDeleteMany(2)).toBe("Delete 2 classes?");
  });
});
