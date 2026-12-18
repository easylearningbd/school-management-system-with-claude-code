// downloadSheetPdf (PRD §8.3): the sheet's picture fitted onto one A4
// landscape page (297 × 210 mm, 10 mm margins), centred across, at the top;
// or, with fit "width" (the attendance reports), as wide as the page and
// cut into pages between rows (pdfPageSlices). html-to-image and jsPDF are
// stand-ins: the page itself is the browser's part (e2e).
import { beforeEach, describe, expect, it, vi } from "vitest";

const toPng = vi.fn<(element: unknown, options: unknown) => Promise<string>>();
const toCanvas =
  vi.fn<(element: unknown, options: unknown) => Promise<unknown>>();
vi.mock("html-to-image", () => ({ toPng, toCanvas }));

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
    addPage = addPage;
    save = save;
  },
}));
const addPage = vi.fn();

const { downloadSheetPdf, pdfPageSlices } = await import("@/lib/pdf-download");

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

describe("pdfPageSlices", () => {
  it("keeps a sheet that fits on one page whole", () => {
    expect(pdfPageSlices(800, 1000, [100, 400])).toEqual([
      { top: 0, height: 800 },
    ]);
  });

  it("cuts at the page's bottom edge when there is nowhere better", () => {
    expect(pdfPageSlices(2500, 1000)).toEqual([
      { top: 0, height: 1000 },
      { top: 1000, height: 1000 },
      { top: 2000, height: 500 },
    ]);
  });

  it("ends each page at the last row that starts on it", () => {
    const rows = [100, 400, 700, 950, 1250, 1550, 1850, 2150];
    expect(pdfPageSlices(2400, 1000, rows)).toEqual([
      { top: 0, height: 950 },
      { top: 950, height: 900 },
      { top: 1850, height: 550 },
    ]);
  });

  it("uses a row starting exactly at the page's edge, in any order, once", () => {
    expect(pdfPageSlices(1500, 1000, [1000, 0, 1000, 1600, -5])).toEqual([
      { top: 0, height: 1000 },
      { top: 1000, height: 500 },
    ]);
  });

  it("cuts a row taller than a page, then goes on at the next row", () => {
    expect(pdfPageSlices(2500, 1000, [100, 2100])).toEqual([
      { top: 0, height: 100 },
      { top: 100, height: 1000 },
      { top: 1100, height: 1000 },
      { top: 2100, height: 400 },
    ]);
  });

  it("covers the whole picture once, in order, no page taller than the room", () => {
    const rows = Array.from({ length: 120 }, (_, i) => 300 + i * 47.4);
    const slices = pdfPageSlices(6000, 1371.8, rows);
    let top = 0;
    for (const slice of slices) {
      expect(slice.top).toBe(top);
      expect(slice.height).toBeGreaterThan(0);
      expect(slice.height).toBeLessThanOrEqual(1371);
      top += slice.height;
    }
    expect(top).toBe(6000);
  });

  it("refuses a page with no room", () => {
    expect(() => pdfPageSlices(100, 0)).toThrow();
  });
});

describe("downloadSheetPdf with fit width", () => {
  /** A stand-in canvas: html-to-image's picture or a page's band. */
  function fakeCanvas(width = 0, height = 0) {
    return {
      width,
      height,
      getContext: () => ({ fillStyle: "", fillRect() {}, drawImage() {} }),
      toDataURL: () => IMAGE,
    };
  }

  it("draws the sheet across the page width onto as many pages as it needs", async () => {
    // 2000 × 5000 pixels at 277 mm wide: 0.1385 mm a pixel, so a page
    // (190 mm) holds 1371 pixels: four pages, no rows to cut at.
    toCanvas.mockResolvedValue(fakeCanvas(2000, 5000));
    vi.stubGlobal("document", { createElement: () => fakeCanvas() });
    const element = {
      getBoundingClientRect: () => ({ top: 0, height: 2500 }),
      querySelectorAll: () => [],
    } as unknown as HTMLElement;
    try {
      await downloadSheetPdf(element, "attendance-report.pdf", "landscape", {
        fit: "width",
      });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(toPng).not.toHaveBeenCalled();
    expect(toCanvas).toHaveBeenCalledWith(element, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
    });
    expect(addPage).toHaveBeenCalledTimes(3);
    expect(addImage).toHaveBeenCalledTimes(4);
    const heights = addImage.mock.calls.map((call) => call[5] as number);
    for (const call of addImage.mock.calls) {
      expect(call.slice(1, 5)).toEqual(["PNG", 10, 10, 277]);
    }
    expect(heights.reduce((sum, h) => sum + h, 0)).toBeCloseTo(692.5);
    expect(Math.max(...heights)).toBeLessThanOrEqual(190);
    expect(save).toHaveBeenCalledWith("attendance-report.pdf");
  });

  it("starts a new page at a row, measured in the picture's pixels", async () => {
    // The sheet is 1000 CSS pixels tall, the picture 2000: a row at 600
    // CSS pixels starts at 1200, the last that fits on the first page.
    toCanvas.mockResolvedValue(fakeCanvas(2000, 2000));
    vi.stubGlobal("document", { createElement: () => fakeCanvas() });
    const row = (top: number) => ({
      getBoundingClientRect: () => ({ top: 50 + top }),
    });
    const element = {
      getBoundingClientRect: () => ({ top: 50, height: 1000 }),
      querySelectorAll: (selector: string) =>
        selector === "tr" ? [row(300), row(600), row(900)] : [],
    } as unknown as HTMLElement;
    try {
      await downloadSheetPdf(element, "a.pdf", "landscape", { fit: "width" });
    } finally {
      vi.unstubAllGlobals();
    }
    const heights = addImage.mock.calls.map((call) => call[5] as number);
    expect(heights).toHaveLength(2);
    expect(heights[0]).toBeCloseTo(1200 * 0.1385);
    expect(heights[1]).toBeCloseTo(800 * 0.1385);
  });
});
