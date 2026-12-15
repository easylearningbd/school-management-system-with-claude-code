// A-53/A-54 Guardian: the phone and search rules, the form's schema and its
// messages, and the server actions against in-memory guardian and file
// tables. Disk writes are mocked: these tests check which files are written
// and deleted, and when (after the commit, or instead of it).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "admin-1", role: "admin" } })),
}));

type FakeGuardian = {
  id: number;
  name: string;
  phone: string;
  phoneDigits: string;
  email: string | null;
  imageFileId: number | null;
  fatherImageFileId: number | null;
  motherImageFileId: number | null;
  [column: string]: unknown;
};
type FakeFile = {
  id: number;
  storageKey: string;
  originalName?: string;
  uploadedById: string;
};

let guardians: FakeGuardian[] = [];
let files: FakeFile[] = [];
let nextId = 1;
let nextFileId = 1;
let failNextWrite: Error | null = null;
// What happened, in order: "commit", "store …", "remove …".
let events: string[] = [];

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

function takeFailure(): void {
  if (failNextWrite) {
    const error = failNextWrite;
    failNextWrite = null;
    throw error;
  }
}

function fileRef(id: number | null) {
  const file = files.find((f) => f.id === id);
  return file ? { id: file.id, storageKey: file.storageKey } : null;
}

const guardian = {
  findFirst: vi.fn(
    async (args: { where: { phoneDigits: string; id?: { not: number } } }) => {
      const found = guardians.find(
        (g) =>
          g.phoneDigits === args.where.phoneDigits &&
          g.id !== args.where.id?.not,
      );
      return found ? { id: found.id } : null;
    },
  ),
  findUnique: vi.fn(async (args: { where: { id: number } }) => {
    const found = guardians.find((g) => g.id === args.where.id);
    if (!found) return null;
    return {
      imageFile: fileRef(found.imageFileId),
      fatherImageFile: fileRef(found.fatherImageFileId),
      motherImageFile: fileRef(found.motherImageFileId),
    };
  }),
  create: vi.fn(async ({ data }: { data: Partial<FakeGuardian> }) => {
    takeFailure();
    if (guardians.some((g) => g.phoneDigits === data.phoneDigits)) {
      throw prismaError("P2002");
    }
    const row: FakeGuardian = {
      name: "",
      phone: "",
      phoneDigits: "",
      email: null,
      imageFileId: null,
      fatherImageFileId: null,
      motherImageFileId: null,
      ...data,
      id: nextId++,
    };
    guardians.push(row);
    return { id: row.id };
  }),
  update: vi.fn(
    async (args: { where: { id: number }; data: Partial<FakeGuardian> }) => {
      takeFailure();
      const row = guardians.find((g) => g.id === args.where.id);
      if (!row) throw prismaError("P2025");
      Object.assign(row, args.data);
      return { id: row.id };
    },
  ),
  delete: vi.fn(async (args: { where: { id: number } }) => {
    const index = guardians.findIndex((g) => g.id === args.where.id);
    if (index < 0) throw prismaError("P2025");
    guardians.splice(index, 1);
    return { id: args.where.id };
  }),
};

const uploadedFile = {
  create: vi.fn(
    async ({
      data,
    }: {
      data: { storageKey: string; originalName: string; uploadedById: string };
    }) => {
      const row = {
        id: nextFileId++,
        storageKey: data.storageKey,
        originalName: data.originalName,
        uploadedById: data.uploadedById,
      };
      files.push(row);
      return { id: row.id };
    },
  ),
  deleteMany: vi.fn(async (args: { where: { id: { in: number[] } } }) => {
    const before = files.length;
    files = files.filter((file) => !args.where.id.in.includes(file.id));
    return { count: before - files.length };
  }),
};

// The guardians that students have (student.guardian_id).
let guardianIdsWithStudents: number[] = [];
const student = {
  findFirst: vi.fn(async (args: { where: { guardianId: number } }) =>
    guardianIdsWithStudents.includes(args.where.guardianId) ? { id: 1 } : null,
  ),
};

// No rollback in the fake: the tests check what the action does on failure.
const prisma = {
  guardian,
  uploadedFile,
  student,
  $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => {
    const result = await run(prisma);
    events.push("commit");
    return result;
  }),
};
vi.mock("@/lib/db", () => ({ prisma }));

let storedCount = 0;
vi.mock("@/lib/uploads", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/uploads")>();
  return {
    ...actual,
    storeFiles: vi.fn(
      async (images: { mimeType: string; originalName: string }[]) =>
        images.map((image) => {
          const storageKey = `00000000-0000-4000-8000-${String(++storedCount).padStart(12, "0")}.png`;
          events.push(`store ${storageKey}`);
          return {
            storageKey,
            mimeType: image.mimeType,
            originalName: image.originalName,
            sizeBytes: 64,
          };
        }),
    ),
    removeStoredFiles: vi.fn(async (list: { storageKey: string }[]) => {
      for (const file of list) events.push(`remove ${file.storageKey}`);
    }),
  };
});

const { revalidatePath } = await import("next/cache");
const uploads = await import("@/lib/uploads");
const { IMAGE_MAX_BYTES, IMAGE_MESSAGES } = await import("@/lib/file-type");
const rules = await import("@/features/students/guardians/rules");
const schemas = await import("@/features/students/guardians/schemas");
const actions = await import("@/features/students/guardians/actions");
const { GUARDIAN_NOUNS, STUDENTS_PATH, TEACHER_STUDENTS_PATH } =
  await import("@/features/students/entities");
const { recordMessages } = await import("@/lib/record");

const m = recordMessages(GUARDIAN_NOUNS);
const M = schemas.GUARDIAN_MESSAGES;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function png(name = "photo.png"): File {
  const bytes = new Uint8Array(64);
  bytes.set(PNG);
  return new File([bytes], name, { type: "image/png" });
}

function form(fields: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

const MINIMAL = {
  name: "ZZ Test Parent",
  phone: "000 111 0001",
  status: "ACTIVE",
};

function seedGuardian(values: Partial<FakeGuardian> = {}): FakeGuardian {
  const row: FakeGuardian = {
    id: nextId++,
    name: "ZZ Test Saved",
    phone: "000 222 0002",
    phoneDigits: "0002220002",
    email: null,
    imageFileId: null,
    fatherImageFileId: null,
    motherImageFileId: null,
    ...values,
  };
  guardians.push(row);
  return row;
}

function seedFile(storageKey: string): number {
  const id = nextFileId++;
  files.push({ id, storageKey, uploadedById: "admin-1" });
  return id;
}

beforeEach(() => {
  vi.clearAllMocks();
  guardians = [];
  files = [];
  nextId = 1;
  nextFileId = 1;
  failNextWrite = null;
  events = [];
  storedCount = 0;
});

describe("guardian rules", () => {
  it("compares mobile numbers by their digits", () => {
    expect(rules.phoneDigits("+1 (202) 555-0134")).toBe("12025550134");
    expect(rules.phoneDigits("000-111-0001")).toBe(
      rules.phoneDigits("0001110001"),
    );
  });

  it.each([
    "+1 (202) 555-0134",
    "000 111 0001",
    "0001110001",
    "1234567",
    "+880-1711-000000",
  ])("accepts the mobile number %j", (phone) => {
    expect(rules.isValidPhone(phone)).toBe(true);
  });

  it.each([
    ["letters", "abc"],
    ["letters among digits", "0171x234567"],
    ["fewer than 7 characters", "12345"],
    ["fewer than 7 digits", "(12) 34-5"],
    ["more than 20 characters", "1".repeat(21)],
    ["a dot", "555.0134.22"],
  ])("refuses %s", (_case, phone) => {
    expect(rules.isValidPhone(phone)).toBe(false);
  });

  it("searches phones only for keywords written like a phone number", () => {
    expect(rules.parseGuardianSearch("  555-0134 ")).toEqual({
      text: "555-0134",
      digits: "5550134",
    });
    expect(rules.parseGuardianSearch("guardian34")).toEqual({
      text: "guardian34",
      digits: null,
    });
    expect(rules.parseGuardianSearch("   ")).toBeNull();
    expect(rules.parseGuardianSearch(undefined)).toBeNull();
    expect(rules.parseGuardianSearch(["Noah", "x"])?.text).toBe("Noah");
    expect(rules.parseGuardianSearch("a".repeat(150))?.text).toHaveLength(100);
  });
});

describe("guardian form schema", () => {
  async function errorsOf(input: Record<string, unknown>) {
    const result = await schemas.guardianSchema.safeParseAsync(input);
    if (result.success) return {};
    return Object.fromEntries(
      result.error.issues.map((issue) => [issue.path[0], issue.message]),
    );
  }

  it("needs a guardian name, mobile and status, with the design's words", async () => {
    expect(await errorsOf({})).toEqual({
      name: "Guardian Name is required",
      phone: "Guardian Mobile is required",
      status: "Status is required",
    });
    expect(await errorsOf({ ...MINIMAL, name: "   ", phone: " " })).toEqual({
      name: M.nameRequired,
      phone: M.phoneRequired,
    });
  });

  it("checks every mobile number and the email", async () => {
    expect(
      await errorsOf({
        ...MINIMAL,
        phone: "abc",
        fatherPhone: "12",
        motherPhone: "x1234567",
        email: "not-an-email",
      }),
    ).toEqual({
      phone: "Enter a valid mobile number",
      fatherPhone: "Enter a valid mobile number",
      motherPhone: "Enter a valid mobile number",
      email: "Enter a valid email address",
    });
  });

  it("names the field and its limit when a value is too long", async () => {
    expect(
      await errorsOf({
        ...MINIMAL,
        name: "a".repeat(101),
        relation: "a".repeat(51),
        placeOfWork: "a".repeat(151),
        fatherIdNumber: "a".repeat(51),
        email: `${"a".repeat(250)}@b.test`,
      }),
    ).toEqual({
      name: "Guardian Name must be 100 characters or less",
      relation: "Guardian Relation must be 50 characters or less",
      placeOfWork: "Place Of Work must be 150 characters or less",
      fatherIdNumber: "Father ID must be 50 characters or less",
      email: "Guardian Email must be 255 characters or less",
    });
  });

  it("trims, lowercases the email and saves empty fields as null", async () => {
    const values = await schemas.guardianSchema.parseAsync({
      ...MINIMAL,
      name: "  ZZ Test Parent ",
      email: " ZZ.Parent@School.TEST ",
      address: "   ",
      fatherName: "",
    });
    expect(values).toMatchObject({
      name: "ZZ Test Parent",
      phone: "000 111 0001",
      email: "zz.parent@school.test",
      address: null,
      fatherName: null,
      profession: null,
    });
    expect(values.image).toBeUndefined();
  });

  it("refuses an image that is not a JPG, PNG or WEBP, or too big", async () => {
    const big = new Uint8Array(IMAGE_MAX_BYTES + 1);
    big.set(PNG);
    expect(
      await errorsOf({
        ...MINIMAL,
        image: new File(["GIF89a......"], "a.gif", { type: "image/gif" }),
        fatherImage: new File(["plain text"], "notes.png"),
        motherImage: new File([big], "big.png"),
      }),
    ).toEqual({
      image: IMAGE_MESSAGES.type,
      fatherImage: IMAGE_MESSAGES.type,
      motherImage: "Image must be 2 MB or smaller",
    });
  });

  it("travels as FormData and back unchanged", async () => {
    const photo = png();
    const values = await schemas.guardianSchema.parseAsync({
      ...MINIMAL,
      email: "zz@school.test",
      image: photo,
    });
    const data = schemas.toGuardianFormData(values);
    // Empty fields and unchosen images are not sent at all.
    expect(data.has("address")).toBe(false);
    expect(data.has("fatherImage")).toBe(false);
    data.append("role", "admin");
    const input = schemas.guardianInputFrom(data);
    expect(input).not.toHaveProperty("role");
    expect(await schemas.guardianSchema.parseAsync(input)).toEqual(values);
  });
});

describe("createGuardian", () => {
  it("saves a guardian with only a name and mobile", async () => {
    const result = await actions.createGuardian(form(MINIMAL));
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(guardians[0]).toMatchObject({
      name: "ZZ Test Parent",
      phone: "000 111 0001",
      phoneDigits: "0001110001",
      email: null,
      imageFileId: null,
    });
    expect(uploads.storeFiles).toHaveBeenCalledWith([]);
    expect(revalidatePath).toHaveBeenCalledWith(STUDENTS_PATH.guardians);
    expect(revalidatePath).toHaveBeenCalledWith(
      TEACHER_STUDENTS_PATH.guardians,
    );
  });

  it("stores the three photos and links each to its field", async () => {
    const result = await actions.createGuardian(
      form({
        ...MINIMAL,
        image: png("me.png"),
        fatherImage: png("dad.png"),
        motherImage: png("mum.png"),
      }),
    );
    expect(result.ok).toBe(true);
    expect(files).toHaveLength(3);
    const saved = guardians[0];
    const nameOf = (id: number | null | undefined) =>
      files.find((file) => file.id === id)?.originalName;
    expect(nameOf(saved?.imageFileId)).toBe("me.png");
    expect(nameOf(saved?.fatherImageFileId)).toBe("dad.png");
    expect(nameOf(saved?.motherImageFileId)).toBe("mum.png");
    expect(files.every((file) => file.uploadedById === "admin-1")).toBe(true);
    expect(uploads.removeStoredFiles).not.toHaveBeenCalled();
  });

  it("refuses a mobile number another guardian has, written another way", async () => {
    seedGuardian({ phone: "0001110001", phoneDigits: "0001110001" });
    const result = await actions.createGuardian(
      form({ ...MINIMAL, phone: "000-111-0001", image: png() }),
    );
    expect(result).toEqual({
      ok: false,
      error: m.checkFields,
      fieldErrors: {
        phone: "A guardian with this mobile number already exists",
      },
    });
    expect(guardians).toHaveLength(1);
    // Refused before any file was written.
    expect(uploads.storeFiles).not.toHaveBeenCalled();
  });

  it("answers the same when the unique index refuses it (P2002), and removes the new files", async () => {
    failNextWrite = prismaError("P2002");
    const result = await actions.createGuardian(
      form({ ...MINIMAL, image: png() }),
    );
    expect(result).toMatchObject({ fieldErrors: { phone: M.phoneTaken } });
    expect(events).toEqual([
      expect.stringMatching(/^store /),
      expect.stringMatching(/^remove /),
    ]);
  });

  it("removes the new files when the save fails, and says so", async () => {
    failNextWrite = new Error("connection lost");
    const result = await actions.createGuardian(
      form({ ...MINIMAL, image: png() }),
    );
    expect(result).toEqual({ ok: false, error: m.saveFailed });
    const stored = events[0]?.replace("store ", "");
    expect(events).toEqual([`store ${stored}`, `remove ${stored}`]);
  });

  it("checks the fields and the photos again on the server", async () => {
    expect(
      await actions.createGuardian(form({ ...MINIMAL, phone: "abc" })),
    ).toMatchObject({ ok: false, fieldErrors: { phone: M.phoneInvalid } });
    expect(
      await actions.createGuardian(
        form({ ...MINIMAL, image: new File(["text"], "renamed.png") }),
      ),
    ).toMatchObject({ ok: false, fieldErrors: { image: IMAGE_MESSAGES.type } });
    expect(await actions.createGuardian({ name: "x" })).toEqual({
      ok: false,
      error: m.saveFailed,
    });
    expect(guardians).toEqual([]);
    expect(uploads.storeFiles).not.toHaveBeenCalled();
  });
});

describe("updateGuardian", () => {
  it("keeps the saved photos when no new one is chosen", async () => {
    const photo = seedFile("00000000-0000-4000-8000-0000000000aa.png");
    const saved = seedGuardian({ imageFileId: photo });
    const result = await actions.updateGuardian(
      saved.id,
      form({ ...MINIMAL, name: "ZZ Test Renamed" }),
    );
    expect(result).toEqual({ ok: true, data: { id: saved.id } });
    expect(saved).toMatchObject({
      name: "ZZ Test Renamed",
      imageFileId: photo,
    });
    expect(files.map((file) => file.id)).toEqual([photo]);
    expect(uploads.removeStoredFiles).toHaveBeenCalledWith([]);
  });

  it("replaces one photo: new row linked, old row deleted, old file removed after the commit", async () => {
    const oldKey = "00000000-0000-4000-8000-0000000000aa.png";
    const motherKey = "00000000-0000-4000-8000-0000000000bb.png";
    const oldPhoto = seedFile(oldKey);
    const motherPhoto = seedFile(motherKey);
    const saved = seedGuardian({
      fatherImageFileId: oldPhoto,
      motherImageFileId: motherPhoto,
    });
    const result = await actions.updateGuardian(
      saved.id,
      form({ ...MINIMAL, fatherImage: png("new-dad.png") }),
    );
    expect(result.ok).toBe(true);
    expect(saved.fatherImageFileId).not.toBe(oldPhoto);
    expect(saved.motherImageFileId).toBe(motherPhoto);
    expect(files.map((file) => file.storageKey)).toEqual([
      motherKey,
      expect.stringMatching(/1\.png$/),
    ]);
    expect(events).toEqual([
      expect.stringMatching(/^store /),
      "commit",
      `remove ${oldKey}`,
    ]);
  });

  it("lets the guardian keep its own mobile number", async () => {
    const saved = seedGuardian({
      phone: "0001110001",
      phoneDigits: "0001110001",
    });
    const result = await actions.updateGuardian(
      saved.id,
      form({ ...MINIMAL, phone: "000 111 0001" }),
    );
    expect(result.ok).toBe(true);
    expect(saved.phone).toBe("000 111 0001");
  });

  it("refuses another guardian's mobile number", async () => {
    seedGuardian({ phone: "0001110001", phoneDigits: "0001110001" });
    const other = seedGuardian({
      phone: "0003330003",
      phoneDigits: "0003330003",
    });
    const result = await actions.updateGuardian(
      other.id,
      form({ ...MINIMAL, phone: "(000) 111-0001" }),
    );
    expect(result).toMatchObject({ fieldErrors: { phone: M.phoneTaken } });
    expect(other.phoneDigits).toBe("0003330003");
  });

  it("says the guardian is gone, and removes the new files", async () => {
    const result = await actions.updateGuardian(
      99,
      form({ ...MINIMAL, image: png() }),
    );
    expect(result).toEqual({
      ok: false,
      error: "This guardian no longer exists",
      code: "NOT_FOUND",
    });
    expect(events).toEqual([
      expect.stringMatching(/^store /),
      "commit",
      expect.stringMatching(/^remove /),
    ]);
    expect(files).toEqual([]);
  });

  it("keeps the old file when the save fails, and removes the new one", async () => {
    const oldKey = "00000000-0000-4000-8000-0000000000aa.png";
    const saved = seedGuardian({ imageFileId: seedFile(oldKey) });
    failNextWrite = new Error("connection lost");
    const result = await actions.updateGuardian(
      saved.id,
      form({ ...MINIMAL, image: png() }),
    );
    expect(result).toEqual({ ok: false, error: m.saveFailed });
    expect(events).not.toContain(`remove ${oldKey}`);
    expect(events.at(-1)).toMatch(/^remove .*1\.png$/);
  });

  it("refuses an id that is not a record id", async () => {
    expect(await actions.updateGuardian("abc", form(MINIMAL))).toEqual({
      ok: false,
      error: m.saveFailed,
    });
  });
});

describe("deleteGuardian", () => {
  it("deletes the guardian, its file rows and then its files", async () => {
    const keys = [
      "00000000-0000-4000-8000-0000000000aa.png",
      "00000000-0000-4000-8000-0000000000bb.png",
    ];
    const saved = seedGuardian({
      imageFileId: seedFile(keys[0] ?? ""),
      motherImageFileId: seedFile(keys[1] ?? ""),
    });
    seedFile("00000000-0000-4000-8000-0000000000cc.png");
    expect(await actions.deleteGuardian(saved.id)).toEqual({ ok: true });
    expect(guardians).toEqual([]);
    expect(files.map((file) => file.storageKey)).toEqual([
      "00000000-0000-4000-8000-0000000000cc.png",
    ]);
    expect(events).toEqual([
      "commit",
      `remove ${keys[0]}`,
      `remove ${keys[1]}`,
    ]);
  });

  it("says the guardian is gone", async () => {
    expect(await actions.deleteGuardian(99)).toEqual({
      ok: false,
      error: m.notFound,
      code: "NOT_FOUND",
    });
    expect(await actions.deleteGuardian("1")).toEqual({
      ok: false,
      error: m.deleteFailed,
    });
  });

  it("refuses a guardian with students, before deleting anything", async () => {
    const saved = seedGuardian();
    guardianIdsWithStudents = [saved.id];
    expect(await actions.deleteGuardian(saved.id)).toEqual({
      ok: false,
      error: "This guardian has students and can't be deleted.",
      code: "IN_USE",
    });
    expect(guardian.delete).not.toHaveBeenCalled();
    expect(guardians).toHaveLength(1);
    guardianIdsWithStudents = [];
  });

  it("refuses when a student arrives after the check (P2003)", async () => {
    const saved = seedGuardian();
    guardian.delete.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteGuardian(saved.id)).toEqual({
      ok: false,
      error: "This guardian has students and can't be deleted.",
      code: "IN_USE",
    });
    expect(uploads.removeStoredFiles).not.toHaveBeenCalled();
  });
});
