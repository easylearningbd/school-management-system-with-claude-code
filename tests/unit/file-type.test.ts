// BR-G5: an image is a JPG, PNG or WEBP by its first bytes, whatever its name
// or reported type, and at most 2 MB. A document is a PDF, DOC, DOCX, JPG or
// PNG, at most 10 MB. The form and the server share these.
import { describe, expect, it } from "vitest";
import {
  detectDocumentType,
  detectImageType,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MESSAGES,
  documentProblem,
  FILE_EXTENSION,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  imageProblem,
  LEAVE_FILE_ACCEPT,
  LEAVE_FILE_LIMIT,
  optionalDocumentSchema,
  optionalImageSchema,
  optionalLeaveFileSchema,
  SAVE_MAX_BYTES,
  totalBytes,
} from "@/lib/file-type";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13];
const WEBP = [
  ...ascii("RIFF"),
  0x24,
  0,
  0,
  0,
  ...ascii("WEBP"),
  ...ascii("VP8 "),
];
const GIF = ascii("GIF89a\x01\x00\x01\x00");
const PDF = ascii("%PDF-1.7\n%");
const DOC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0];
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0x06, 0, 0x08, 0, 0, 0];
const DOCX_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const WAV = [...ascii("RIFF"), 0x24, 0, 0, 0, ...ascii("WAVEfmt ")];

function ascii(text: string): number[] {
  return [...text].map((char) => char.charCodeAt(0));
}

/** A file of `size` bytes that starts with `head`, named and typed as given. */
function fileOf(
  head: number[],
  size = 200,
  name = "photo.png",
  type = "image/png",
): File {
  const bytes = new Uint8Array(Math.max(size, head.length));
  bytes.set(head);
  return new File([bytes], name, { type });
}

describe("detectImageType", () => {
  it.each([
    ["JPEG", JPEG, "image/jpeg"],
    ["PNG", PNG, "image/png"],
    ["WEBP", WEBP, "image/webp"],
  ] as const)("knows a %s by its signature", (_name, head, type) => {
    expect(detectImageType(new Uint8Array(head))).toBe(type);
  });

  it.each([
    ["a GIF", GIF],
    ["a RIFF file that is not WEBP (WAV)", WAV],
    ["text", ascii("hello, this is a text file")],
    ["an empty file", []],
    ["the first two bytes of a JPEG only", [0xff, 0xd8]],
    ["a PNG signature cut short", PNG.slice(0, 7)],
  ])("refuses %s", (_name, head) => {
    expect(detectImageType(new Uint8Array(head))).toBeNull();
  });
});

describe("imageProblem", () => {
  it("accepts a small JPG, PNG and WEBP, and exactly 2 MB", async () => {
    expect(await imageProblem(fileOf(JPEG, 500, "a.jpg"))).toBeNull();
    expect(await imageProblem(fileOf(PNG))).toBeNull();
    expect(await imageProblem(fileOf(WEBP, 300, "a.webp"))).toBeNull();
    expect(await imageProblem(fileOf(PNG, IMAGE_MAX_BYTES))).toBeNull();
  });

  it("judges by content: a text file named .png with type image/png is refused", async () => {
    const renamed = fileOf(ascii("just some text"), 40, "notes.png");
    expect(await imageProblem(renamed)).toBe(IMAGE_MESSAGES.type);
  });

  it("refuses a GIF, even one that claims to be a PNG", async () => {
    expect(await imageProblem(fileOf(GIF, 100, "a.gif", "image/gif"))).toBe(
      "Image must be a JPG, PNG or WEBP file",
    );
    expect(await imageProblem(fileOf(GIF, 100, "a.png"))).toBe(
      IMAGE_MESSAGES.type,
    );
  });

  it("refuses an image one byte over 2 MB", async () => {
    expect(await imageProblem(fileOf(PNG, IMAGE_MAX_BYTES + 1))).toBe(
      "Image must be 2 MB or smaller",
    );
  });

  it("names the type first when a large file is not an image either", async () => {
    expect(await imageProblem(fileOf(ascii("text"), IMAGE_MAX_BYTES + 1))).toBe(
      IMAGE_MESSAGES.type,
    );
  });
});

describe("optionalImageSchema", () => {
  it("lets nothing through as nothing", async () => {
    expect(await optionalImageSchema.parseAsync(undefined)).toBeUndefined();
  });

  it("passes a good image on unchanged", async () => {
    const file = fileOf(PNG);
    expect(await optionalImageSchema.parseAsync(file)).toBe(file);
  });

  it.each([
    ["a GIF", fileOf(GIF, 100, "a.gif", "image/gif"), IMAGE_MESSAGES.type],
    ["a big PNG", fileOf(PNG, IMAGE_MAX_BYTES + 1), IMAGE_MESSAGES.size],
    ["a string", "photo.png", IMAGE_MESSAGES.type],
  ])("refuses %s with one message", async (_name, value, message) => {
    const result = await optionalImageSchema.safeParseAsync(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      message,
    ]);
  });
});

describe("detectDocumentType", () => {
  it.each([
    ["PDF", PDF, "a.pdf", "application/pdf"],
    ["DOC", DOC, "a.doc", "application/msword"],
    ["DOCX", ZIP, "a.docx", DOCX_TYPE],
    ["DOCX named in capitals", ZIP, "REPORT.DOCX", DOCX_TYPE],
    ["JPG", JPEG, "scan.jpg", "image/jpeg"],
    ["PNG", PNG, "scan.png", "image/png"],
  ] as const)("knows a %s by its bytes", (_name, head, name, type) => {
    expect(detectDocumentType(new Uint8Array(head), name)).toBe(type);
  });

  it.each([
    ["a ZIP not named .docx", ZIP, "a.zip"],
    ["a ZIP named .xlsx", ZIP, "a.xlsx"],
    ["a ZIP named .docx.zip", ZIP, "a.docx.zip"],
    ["a GIF", GIF, "a.gif"],
    ["a WEBP (an image, not a document type)", WEBP, "a.webp"],
    ["text renamed .pdf", ascii("hello, not a PDF"), "a.pdf"],
    ["text renamed .docx", ascii("hello, not a DOCX"), "a.docx"],
    ["an empty file", [], "a.pdf"],
    ["a PDF signature cut short", PDF.slice(0, 3), "a.pdf"],
  ])("refuses %s", (_name, head, name) => {
    expect(detectDocumentType(new Uint8Array(head), name)).toBeNull();
  });

  it("gives each stored type its extension", () => {
    expect(FILE_EXTENSION["application/pdf"]).toBe("pdf");
    expect(FILE_EXTENSION["application/msword"]).toBe("doc");
    expect(FILE_EXTENSION[DOCX_TYPE]).toBe("docx");
    expect(FILE_EXTENSION["image/jpeg"]).toBe("jpg");
  });
});

describe("documentProblem", () => {
  it("accepts each type, and exactly 10 MB", async () => {
    expect(await documentProblem(fileOf(PDF, 300, "a.pdf"))).toBeNull();
    expect(await documentProblem(fileOf(DOC, 300, "a.doc"))).toBeNull();
    expect(await documentProblem(fileOf(ZIP, 300, "a.docx"))).toBeNull();
    expect(await documentProblem(fileOf(JPEG, 300, "a.jpg"))).toBeNull();
    expect(
      await documentProblem(fileOf(PDF, DOCUMENT_MAX_BYTES, "a.pdf")),
    ).toBeNull();
  });

  it("refuses by content first, then by size", async () => {
    expect(
      await documentProblem(fileOf(ascii("plain text"), 40, "notes.pdf")),
    ).toBe("Document must be a PDF, DOC, DOCX, JPG or PNG file");
    expect(await documentProblem(fileOf(GIF, 100, "a.gif"))).toBe(
      DOCUMENT_MESSAGES.type,
    );
    expect(
      await documentProblem(fileOf(PDF, DOCUMENT_MAX_BYTES + 1, "a.pdf")),
    ).toBe("Document must be 10 MB or smaller");
    expect(
      await documentProblem(
        fileOf(ascii("text"), DOCUMENT_MAX_BYTES + 1, "a.pdf"),
      ),
    ).toBe(DOCUMENT_MESSAGES.type);
  });
});

describe("optionalDocumentSchema", () => {
  it("lets nothing through as nothing, and a good document unchanged", async () => {
    expect(await optionalDocumentSchema.parseAsync(undefined)).toBeUndefined();
    const file = fileOf(PDF, 300, "a.pdf");
    expect(await optionalDocumentSchema.parseAsync(file)).toBe(file);
  });

  it.each([
    ["a GIF", fileOf(GIF, 100, "a.gif"), DOCUMENT_MESSAGES.type],
    [
      "a big PDF",
      fileOf(PDF, DOCUMENT_MAX_BYTES + 1, "a.pdf"),
      DOCUMENT_MESSAGES.size,
    ],
    ["a string", "a.pdf", DOCUMENT_MESSAGES.type],
  ])("refuses %s with one message", async (_name, value, message) => {
    const result = await optionalDocumentSchema.safeParseAsync(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      message,
    ]);
  });
});

describe("a leave attachment (A-42, S-08)", () => {
  it("takes a PDF, JPG or PNG of up to 5 MB", async () => {
    for (const file of [
      fileOf(PDF, 300, "note.pdf"),
      fileOf(JPEG, 300, "note.jpg"),
      fileOf(PNG, 300, "note.png"),
      fileOf(PDF, 5 * 1024 * 1024, "note.pdf"),
    ]) {
      expect(await documentProblem(file, LEAVE_FILE_LIMIT)).toBeNull();
    }
  });

  it("refuses Word files, other types and anything over 5 MB", async () => {
    expect(
      await documentProblem(fileOf(DOC, 300, "a.doc"), LEAVE_FILE_LIMIT),
    ).toBe("Attachment must be a PDF, JPG or PNG file");
    expect(
      await documentProblem(fileOf(ZIP, 300, "a.docx"), LEAVE_FILE_LIMIT),
    ).toBe(LEAVE_FILE_LIMIT.messages.type);
    expect(
      await documentProblem(fileOf(GIF, 300, "a.gif"), LEAVE_FILE_LIMIT),
    ).toBe(LEAVE_FILE_LIMIT.messages.type);
    expect(
      await documentProblem(
        fileOf(PDF, 5 * 1024 * 1024 + 1, "a.pdf"),
        LEAVE_FILE_LIMIT,
      ),
    ).toBe("Attachment must be 5 MB or smaller");
  });

  it("checks the field the same way, and offers only those types", async () => {
    expect(await optionalLeaveFileSchema.parseAsync(undefined)).toBeUndefined();
    const result = await optionalLeaveFileSchema.safeParseAsync(
      fileOf(DOC, 300, "a.doc"),
    );
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      LEAVE_FILE_LIMIT.messages.type,
    ]);
    expect(LEAVE_FILE_ACCEPT).not.toMatch(/doc/);
    expect(LEAVE_FILE_ACCEPT).toContain(".pdf");
  });

  it("leaves the other documents' types as they were", async () => {
    expect(await documentProblem(fileOf(DOC, 300, "a.doc"))).toBeNull();
  });
});

describe("totalBytes", () => {
  it("adds up the files a save sends, skipping empty slots", () => {
    expect(totalBytes([])).toBe(0);
    expect(
      totalBytes([
        fileOf(PDF, 1000, "a.pdf"),
        null,
        undefined,
        fileOf(PNG, 24),
      ]),
    ).toBe(1024);
    expect(SAVE_MAX_BYTES).toBe(20 * 1024 * 1024);
  });
});
