// downloadSheetPdf (PRD §8.3): the sheet's picture fitted onto one A4
// landscape page (297 × 210 mm, 10 mm margins), centred across, at the top.
// html-to-image and jsPDF are stand-ins: the page itself is the browser's
// part (e2e).
import { beforeEach, describe, expect, it, vi } from "vitest";

const toPng = vi.fn<(element: unknown, options: unknown) => Promise<string>>();
vi.mock("html-to-image", () => ({ toPng }));

let imageSize = { width: 2000, height: 1000 };
const addImage = vi.fn();
const save = vi.fn();
const created = vi.fn();
vi.mock("jspdf", () => ({
  jsPDF: class {
    constructor(options: unknown) {
      created(options);
    }
    getImageProperties() {
      return imageSize;
    }
    addImage = addImage;
    save = save;
  },
}));

const { downloadSheetPdf } = await import("@/lib/pdf-download");

const sheet = {} as HTMLElement;
const IMAGE = "data:image/png;base64,AAAA";

beforeEach(() => {
  vi.clearAllMocks();
  toPng.mockResolvedValue(IMAGE);
  imageSize = { width: 2000, height: 1000 };
});

describe("downloadSheetPdf", () => {
  it("draws the sheet at twice the pixels on white, onto an A4 landscape page", async () => {
    await downloadSheetPdf(sheet, "exam-routine-final-exam-three-b.pdf");
    expect(toPng).toHaveBeenCalledWith(sheet, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
    });
    expect(created).toHaveBeenCalledWith({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    expect(save).toHaveBeenCalledWith("exam-routine-final-exam-three-b.pdf");
  });

  it("fits a wide sheet to the page width, centred", async () => {
    await downloadSheetPdf(sheet, "a.pdf");
    // 277 mm wide fits; its height follows the shape: 138.5 mm.
    expect(addImage).toHaveBeenCalledWith(
      IMAGE,
      "PNG",
      10,
      10,
      277,
      138.5,
      undefined,
      "FAST",
    );
  });

  it("fits a tall sheet to the page height, centred across", async () => {
    imageSize = { width: 1000, height: 2000 };
    await downloadSheetPdf(sheet, "a.pdf");
    const [, , x, y, w, h] = addImage.mock.calls[0] ?? [];
    expect(h).toBeCloseTo(190);
    expect(w).toBeCloseTo(95);
    expect(x).toBeCloseTo(101);
    expect(y).toBe(10);
  });

  it("draws a portrait sheet (the marksheet) onto an A4 portrait page", async () => {
    imageSize = { width: 1000, height: 1200 };
    await downloadSheetPdf(
      sheet,
      "marksheet-final-exam-2023316.pdf",
      "portrait",
    );
    expect(created).toHaveBeenCalledWith({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    // 190 mm wide fits (228 mm tall, under 277): centred across 210 mm.
    const [, , x, y, w, h] = addImage.mock.calls[0] ?? [];
    expect(w).toBeCloseTo(190);
    expect(h).toBeCloseTo(228);
    expect(x).toBeCloseTo(10);
    expect(y).toBe(10);
  });

  it("lets the caller tell the user when the picture can't be made", async () => {
    toPng.mockRejectedValue(new Error("tainted canvas"));
    await expect(downloadSheetPdf(sheet, "a.pdf")).rejects.toThrow(
      "tainted canvas",
    );
    expect(save).not.toHaveBeenCalled();
  });
});
