// BR-G5: an image is a JPG, PNG or WEBP by its first bytes, whatever its name
// or reported type, and at most 2 MB. The form and the server share these.
import { describe, expect, it } from "vitest";
import {
  detectImageType,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  imageProblem,
  optionalImageSchema,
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
