// "Pdf Download" of the printable sheets (PRD §8.3): html-to-image takes a
// picture of the sheet as it is on the page and jsPDF puts it on one A4
// landscape page, so the file matches what is shown. Client only: it reads
// the page. Used by S-03 Class Routine and the exam routine.

const A4 = { width: 297, height: 210 } as const;
const PDF_MARGIN = 10;

/**
 * Draws `element` onto one A4 landscape page, as large as the page allows
 * while keeping its shape, and saves it as `fileName`. The element must be
 * rendered (on screen or off it, not display: none). Throws if the picture
 * or the file can't be made; the caller tells the user.
 */
export async function downloadSheetPdf(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  // Loaded on demand: only the download buttons need them.
  const [{ toPng }, { jsPDF }] = await Promise.all([
    import("html-to-image"),
    import("jspdf"),
  ]);
  const image = await toPng(element, {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
  });
  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const { width, height } = pdf.getImageProperties(image);
  const scale = Math.min(
    (A4.width - 2 * PDF_MARGIN) / width,
    (A4.height - 2 * PDF_MARGIN) / height,
  );
  const w = width * scale;
  const h = height * scale;
  // Stored uncompressed, a sheet's pixels make a file of about 9 MB;
  // deflated ("FAST"), a few hundred KB, with no loss.
  pdf.addImage(
    image,
    "PNG",
    (A4.width - w) / 2,
    PDF_MARGIN,
    w,
    h,
    undefined,
    "FAST",
  );
  pdf.save(fileName);
}
