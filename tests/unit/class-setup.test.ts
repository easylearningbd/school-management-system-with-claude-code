// A-06 Class Setup: the form's schema and the BR-A1 / BR-G2 rules.
import { describe, expect, it } from "vitest";
import type * as z from "zod";
import {
  choiceLabel,
  classSetupErrors,
  sectionsInUseMessage,
  sectionsWithStudentsMessage,
  type ClassSetupFacts,
} from "@/features/academic/class-setup/rules";
import {
  classSetupSchema,
  type ClassSetupValues,
} from "@/features/academic/class-setup/schemas";

function messages(result: z.ZodSafeParseResult<unknown>): string[] {
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

const GOOD = { classId: "3", sectionIds: [2, 1], status: "ACTIVE" };

describe("classSetupSchema", () => {
  it("reads the class id, and sorts and de-duplicates the sections", () => {
    const result = classSetupSchema.safeParse({
      ...GOOD,
      sectionIds: [5, 2, 5],
    });
    expect(result.data).toEqual({
      classId: 3,
      sectionIds: [2, 5],
      status: "ACTIVE",
    });
  });

  it("accepts its own output, as the server parses it again", () => {
    const first = classSetupSchema.parse(GOOD);
    expect(classSetupSchema.parse(first)).toEqual(first);
  });

  it.each(["", "  ", "abc", "0", "-1", "1.5", "99999999999"])(
    "asks for a class when the select holds %j",
    (classId) => {
      const result = classSetupSchema.safeParse({ ...GOOD, classId });
      expect(messages(result)).toEqual(["Class is required"]);
    },
  );

  it("asks for at least one section", () => {
    for (const sectionIds of [[], undefined, "1"]) {
      const result = classSetupSchema.safeParse({ ...GOOD, sectionIds });
      expect(messages(result)).toEqual(["Select at least one section"]);
    }
  });

  it("refuses section ids that are not record ids", () => {
    const result = classSetupSchema.safeParse({ ...GOOD, sectionIds: [0] });
    expect(messages(result)).toEqual([
      "One or more selected sections are no longer available",
    ]);
  });

  it("asks for a status", () => {
    for (const status of [undefined, "", "DELETED"]) {
      const result = classSetupSchema.safeParse({ ...GOOD, status });
      expect(messages(result)).toEqual(["Status is required"]);
    }
  });
});

describe("classSetupErrors", () => {
  const values: ClassSetupValues = {
    classId: 3,
    sectionIds: [1, 2],
    status: "ACTIVE",
  };
  const fine: ClassSetupFacts = {
    classStatus: "ACTIVE",
    setupIdOfClass: null,
    sections: [
      { id: 1, status: "ACTIVE" },
      { id: 2, status: "ACTIVE" },
    ],
  };

  it("allows an active class without a setup and active sections", () => {
    expect(classSetupErrors(values, fine)).toBeNull();
  });

  it("refuses a class that is gone or inactive", () => {
    for (const classStatus of [null, "INACTIVE"] as const) {
      expect(classSetupErrors(values, { ...fine, classStatus })).toEqual({
        classId: "The selected class is no longer available",
      });
    }
  });

  it("refuses a class that already has a setup (BR-A1)", () => {
    expect(classSetupErrors(values, { ...fine, setupIdOfClass: 9 })).toEqual({
      classId: "This class is already set up",
    });
  });

  it("refuses sections that are gone or inactive", () => {
    const gone = { ...fine, sections: [{ id: 1, status: "ACTIVE" as const }] };
    const inactive = {
      ...fine,
      sections: [
        { id: 1, status: "ACTIVE" as const },
        { id: 2, status: "INACTIVE" as const },
      ],
    };
    for (const facts of [gone, inactive]) {
      expect(classSetupErrors(values, facts)).toEqual({
        sectionIds: "One or more selected sections are no longer available",
      });
    }
  });

  describe("on edit", () => {
    const editing = { setupId: 9, classId: 3, sectionIds: [2] };

    it("is not a duplicate of itself", () => {
      expect(
        classSetupErrors(values, { ...fine, setupIdOfClass: 9 }, editing),
      ).toBeNull();
    });

    it("keeps its own class and sections after they were made inactive", () => {
      const facts: ClassSetupFacts = {
        classStatus: "INACTIVE",
        setupIdOfClass: 9,
        sections: [
          { id: 1, status: "ACTIVE" },
          { id: 2, status: "INACTIVE" },
        ],
      };
      expect(classSetupErrors(values, facts, editing)).toBeNull();
    });

    it("can't add an inactive section or switch to an inactive class", () => {
      const facts: ClassSetupFacts = {
        classStatus: "INACTIVE",
        setupIdOfClass: null,
        sections: [
          { id: 1, status: "INACTIVE" },
          { id: 2, status: "ACTIVE" },
        ],
      };
      expect(
        classSetupErrors(values, facts, { ...editing, classId: 4 }),
      ).toEqual({
        classId: "The selected class is no longer available",
        sectionIds: "One or more selected sections are no longer available",
      });
    });

    it("can't take a class that another setup has", () => {
      expect(
        classSetupErrors(
          values,
          { ...fine, setupIdOfClass: 5 },
          { ...editing, classId: 4 },
        ),
      ).toEqual({ classId: "This class is already set up" });
    });
  });
});

describe("choiceLabel", () => {
  it("marks an inactive choice", () => {
    expect(choiceLabel("A", "ACTIVE")).toBe("A");
    expect(choiceLabel("A", "INACTIVE")).toBe("A (Inactive)");
  });
});

describe("sectionsWithStudentsMessage", () => {
  it("names the sections that still have students in the class", () => {
    expect(sectionsWithStudentsMessage(["B"])).toBe(
      "Section B has students in this class and can't be removed.",
    );
    expect(sectionsWithStudentsMessage(["A", "B"])).toBe(
      "Sections A and B have students in this class and can't be removed.",
    );
  });
});

describe("sectionsInUseMessage", () => {
  it("names the sections Subject Assign still uses (BR-A1)", () => {
    expect(sectionsInUseMessage(["A"])).toBe(
      "Section A is used in Subject Assign for this class and can't be removed.",
    );
    expect(sectionsInUseMessage(["A", "B", "C"])).toBe(
      "Sections A, B and C are used in Subject Assign for this class and can't be removed.",
    );
  });

  it("names the sections the class routine still uses", () => {
    expect(sectionsInUseMessage(["B"], "the class routine")).toBe(
      "Section B is used in the class routine for this class and can't be removed.",
    );
    expect(sectionsInUseMessage(["A", "B"], "the class routine")).toBe(
      "Sections A and B are used in the class routine for this class and can't be removed.",
    );
  });
});
