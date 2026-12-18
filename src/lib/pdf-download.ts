// "Pdf Download" of the printable sheets (PRD §8.3): html-to-image takes a
// picture of the sheet as it is on the page and jsPDF puts it on A4, so the
// file matches what is shown. Client only: it reads the page.
// - fit "page" (the default): the whole sheet on one page. Landscape for
//   S-03 Class Routine and the exam routine; portrait for S-09 the
//   marksheet.
// - fit "width": the sheet as wide as the page, continued onto more pages
//   when it is taller, cut between table rows where it can be (the
//   attendance reports, whose rows have no fixed count).
import type { jsPDF } from "jspdf";

export type PdfOrientation = "landscape" | "portrait";

export type PdfOptions = {
  /** "page" (default): one page; "width": the page's width, more pages. */
  fit?: "page" | "width";
  /**
   * fit "width": the elements whose tops are good places to start a new
   * page. Table rows by default.
   */
  breakAt?: string;
};

const A4: Record<PdfOrientation, { width: number; height: number }> = {
  landscape: { width: 297, height: 210 },
  portrait: { width: 210, height: 297 },
};
const PDF_MARGIN = 10;
const PIXEL_RATIO = 2;

/** A band of the sheet's picture: `height` pixels from `top`. */
export type PdfSlice = { top: number; height: number };

/**
 * How a picture `imageHeight` pixels tall is cut into pages that hold
 * `pageHeight` pixels each. A page ends at the last of `breaks` (pixels from
 * the top: where rows start) that fits on it, so no row is cut in half;
 * only a page with no break on it is cut at its bottom edge. Every slice
 * but the last is at most `pageHeight` tall, and together they cover the
 * picture once, in order.
 */
export function pdfPageSlices(
  imageHeight: number,
  pageHeight: number,
  breaks: readonly number[] = [],
): PdfSlice[] {
  if (!(pageHeight > 0)) throw new Error("pageHeight must be positive");
  const height = Math.max(0, Math.round(imageHeight));
  const room = Math.max(1, Math.floor(pageHeight));
  const cuts = [...new Set(breaks.map(Math.round))]
    .filter((at) => at > 0 && at < height)
    .sort((a, b) => a - b);
  const slices: PdfSlice[] = [];
  let top = 0;
  while (height - top > room) {
    const limit = top + room;
    let cut = limit;
    for (const at of cuts) {
      if (at > top && at <= limit) cut = at;
    }
    slices.push({ top, height: cut - top });
    top = cut;
  }
  slices.push({ top, height: height - top });
  return slices;
}

/**
 * Draws `element` onto A4 (landscape unless told otherwise) and saves it as
 * `fileName`: on one page, as large as the page allows while keeping its
 * shape, or with `{ fit: "width" }` as wide as the page and on as many
 * pages as it needs. The element must be rendered (on screen or off it,
 * not display: none). Throws if the picture or the file can't be made; the
 * caller tells the user.
 */
export async function downloadSheetPdf(
  element: HTMLElement,
  fileName: string,
  orientation: PdfOrientation = "landscape",
  options: PdfOptions = {},
): Promise<void> {
  const page = A4[orientation];
  // Loaded on demand: only the download buttons need them.
  const [pictures, { jsPDF }] = await Promise.all([
    import("html-to-image"),
    import("jspdf"),
  ]);
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const picture = { pixelRatio: PIXEL_RATIO, backgroundColor: "#ffffff" };

  if (options.fit === "width") {
    const canvas = await pictures.toCanvas(element, picture);
    addAcrossPages(pdf, canvas, page, rowTops(element, canvas, options));
    pdf.save(fileName);
    return;
  }

  const image = await pictures.toPng(element, picture);
  const { width, height } = pdf.getImageProperties(image);
  const scale = Math.min(
    (page.width - 2 * PDF_MARGIN) / width,
    (page.height - 2 * PDF_MARGIN) / height,
  );
  const w = width * scale;
  const h = height * scale;
  // Stored uncompressed, a sheet's pixels make a file of about 9 MB;
  // deflated ("FAST"), a few hundred KB, with no loss.
  pdf.addImage(
    image,
    "PNG",
    (page.width - w) / 2,
    PDF_MARGIN,
    w,
    h,
    undefined,
    "FAST",
  );
  pdf.save(fileName);
}

/** Where the break elements start, in the picture's pixels. */
function rowTops(
  element: HTMLElement,
  canvas: HTMLCanvasElement,
  options: PdfOptions,
): number[] {
  const box = element.getBoundingClientRect();
  if (box.height === 0) return [];
  const ratio = canvas.height / box.height;
  return Array.from(
    element.querySelectorAll(options.breakAt ?? "tr"),
    (node) => (node.getBoundingClientRect().top - box.top) * ratio,
  );
}

/** The picture at the page's width, one slice per page. */
function addAcrossPages(
  pdf: jsPDF,
  canvas: HTMLCanvasElement,
  page: { width: number; height: number },
  breaks: readonly number[],
): void {
  const width = page.width - 2 * PDF_MARGIN;
  const mmPerPixel = width / canvas.width;
  const slices = pdfPageSlices(
    canvas.height,
    (page.height - 2 * PDF_MARGIN) / mmPerPixel,
    breaks,
  );
  slices.forEach((slice, index) => {
    if (index > 0) pdf.addPage();
    const band = document.createElement("canvas");
    band.width = canvas.width;
    band.height = Math.max(1, slice.height);
    const context = band.getContext("2d");
    if (!context) throw new Error("No 2D canvas");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, band.width, band.height);
    context.drawImage(
      canvas,
      0,
      slice.top,
      canvas.width,
      band.height,
      0,
      0,
      band.width,
      band.height,
    );
    pdf.addImage(
      band.toDataURL("image/png"),
      "PNG",
      PDF_MARGIN,
      PDF_MARGIN,
      width,
      band.height * mmPerPixel,
      undefined,
      "FAST",
    );
  });
}
