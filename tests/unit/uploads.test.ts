// The upload helpers against a temporary folder outside the project: random
// names, the bytes as sent, nothing left behind on failure, and no way to
// read or delete outside UPLOAD_DIR.
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ prisma: {} }));
// writeFile can be made to fail once, to test the clean-up.
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

const fs = await import("node:fs/promises");
const uploads = await import("@/lib/uploads");
const {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MESSAGES,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  LEAVE_FILE_LIMIT,
} = await import("@/lib/file-type");

const dir = await mkdtemp(path.join(tmpdir(), "sunrise-uploads-"));
process.env.UPLOAD_DIR = dir;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];
const ZIP = [0x50, 0x4b, 0x03, 0x04];

function fileOf(head: number[], size = 64, name = "photo.png"): File {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  bytes[size - 1] = 7; // so the stored bytes can be compared
  return new File([bytes], name, { type: "image/png" });
}

async function checked(file: File) {
  const result = await uploads.checkImage(file);
  if (!result.ok) throw new Error(result.error);
  return result.file;
}

async function checkedDocument(file: File) {
  const result = await uploads.checkDocument(file);
  if (!result.ok) throw new Error(result.error);
  return result.file;
}

beforeEach(async () => {
  vi.clearAllMocks();
  for (const name of await readdir(dir)) await rm(path.join(dir, name));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("checkImage", () => {
  it("reads a good image with its detected type and a clean name", async () => {
    const result = await uploads.checkImage(
      fileOf(JPEG, 64, "C:\\Users\\me\\Pictures\\dad.png"),
    );
    expect(result).toMatchObject({
      ok: true,
      file: { mimeType: "image/jpeg", originalName: "dad.png" },
    });
  });

  it("refuses by content and by size", async () => {
    expect(await uploads.checkImage(new File(["plain text"], "a.png"))).toEqual(
      { ok: false, error: IMAGE_MESSAGES.type },
    );
    expect(await uploads.checkImage(fileOf(PNG, IMAGE_MAX_BYTES + 1))).toEqual({
      ok: false,
      error: IMAGE_MESSAGES.size,
    });
  });
});

describe("checkDocument", () => {
  it("reads a PDF, a DOCX by its name, and a photo of a document", async () => {
    expect(
      await uploads.checkDocument(fileOf(PDF, 64, "D:\\scans\\birth.pdf")),
    ).toMatchObject({
      ok: true,
      file: { mimeType: "application/pdf", originalName: "birth.pdf" },
    });
    expect(
      await uploads.checkDocument(fileOf(ZIP, 64, "report.DOCX")),
    ).toMatchObject({
      ok: true,
      file: {
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
    });
    expect(await uploads.checkDocument(fileOf(PNG))).toMatchObject({
      ok: true,
      file: { mimeType: "image/png" },
    });
  });

  it("refuses by content and by size", async () => {
    // A text file renamed to .pdf, and a ZIP that is not named .docx.
    expect(
      await uploads.checkDocument(new File(["plain text"], "a.pdf")),
    ).toEqual({ ok: false, error: DOCUMENT_MESSAGES.type });
    expect(await uploads.checkDocument(fileOf(ZIP, 64, "a.zip"))).toEqual({
      ok: false,
      error: DOCUMENT_MESSAGES.type,
    });
    expect(
      await uploads.checkDocument(fileOf(PDF, DOCUMENT_MAX_BYTES + 1, "a.pdf")),
    ).toEqual({ ok: false, error: DOCUMENT_MESSAGES.size });
  });

  it("keeps to a limit's own types: a leave attachment is no Word file", async () => {
    const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    expect(
      await uploads.checkDocument(fileOf(OLE, 64, "a.doc"), LEAVE_FILE_LIMIT),
    ).toEqual({ ok: false, error: LEAVE_FILE_LIMIT.messages.type });
    expect(
      await uploads.checkDocument(fileOf(PDF, 64, "a.pdf"), LEAVE_FILE_LIMIT),
    ).toMatchObject({ ok: true, file: { mimeType: "application/pdf" } });
  });
});

describe("storeFiles, readStoredFile, removeStoredFiles", () => {
  it("stores each image under a new random name with its type's extension", async () => {
    const png = await checked(fileOf(PNG, 64, "secret-name.png"));
    const jpg = await checked(fileOf(JPEG, 80, "secret-name.png"));
    const stored = await uploads.storeFiles([png, jpg]);

    expect(stored).toHaveLength(2);
    expect(stored[0]?.storageKey).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(stored[1]?.storageKey).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(stored[0]?.storageKey).not.toBe(stored[1]?.storageKey);
    expect(stored[0]).toMatchObject({ mimeType: "image/png", sizeBytes: 64 });
    expect((await readdir(dir)).sort()).toEqual(
      stored.map((file) => file.storageKey).sort(),
    );
    expect((await readdir(dir)).join()).not.toContain("secret");

    const key = stored[0]?.storageKey ?? "";
    expect(await uploads.readStoredFile(key)).toEqual(png.bytes);
    expect(new Uint8Array(await readFile(path.join(dir, key)))).toEqual(
      png.bytes,
    );
  });

  it("stores documents with their type's extension", async () => {
    const stored = await uploads.storeFiles([
      await checkedDocument(fileOf(PDF, 64, "a.pdf")),
      await checkedDocument(fileOf(ZIP, 64, "b.docx")),
    ]);
    expect(stored.map((file) => file.storageKey.split(".")[1])).toEqual([
      "pdf",
      "docx",
    ]);
    const key = stored[1]?.storageKey ?? "";
    expect(await uploads.readStoredFile(key)).not.toBeNull();
  });

  it("removes what it wrote when a later write fails", async () => {
    const image = await checked(fileOf(PNG));
    const real =
      await vi.importActual<typeof import("node:fs/promises")>(
        "node:fs/promises",
      );
    vi.mocked(fs.writeFile)
      .mockImplementationOnce(real.writeFile)
      .mockRejectedValueOnce(new Error("disk full"));
    await expect(uploads.storeFiles([image, image])).rejects.toThrow(
      "disk full",
    );
    expect(await readdir(dir)).toEqual([]);
  });

  it("deletes files, and skips one that is already gone", async () => {
    const [stored] = await uploads.storeFiles([await checked(fileOf(PNG))]);
    const key = stored?.storageKey ?? "";
    await uploads.removeStoredFiles([{ id: 1, storageKey: key }]);
    expect(await readdir(dir)).toEqual([]);
    await expect(
      uploads.removeStoredFiles([{ id: 1, storageKey: key }]),
    ).resolves.toBeUndefined();
    expect(await uploads.readStoredFile(key)).toBeNull();
  });

  it("never touches a path it did not make", async () => {
    await expect(uploads.readStoredFile("../.env")).rejects.toThrow(
      "Not a storage key",
    );
    await expect(
      uploads.readStoredFile("00000000-0000-0000-0000-000000000000.exe"),
    ).rejects.toThrow("Not a storage key");
    // removeStoredFiles logs and carries on, without the key's path.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await uploads.removeStoredFiles([{ id: 9, storageKey: "../../x.png" }]);
    expect(log).toHaveBeenCalledWith(
      "[uploads] could not delete a stored file:",
      expect.objectContaining({ fileId: 9, storageKey: undefined }),
    );
    log.mockRestore();
  });

  it("uses UPLOAD_DIR, or uploads/ in the project folder", () => {
    expect(uploads.uploadDir()).toBe(path.resolve(dir));
    const saved = process.env.UPLOAD_DIR;
    delete process.env.UPLOAD_DIR;
    expect(uploads.uploadDir()).toBe(path.resolve("uploads"));
    process.env.UPLOAD_DIR = saved;
  });
});
