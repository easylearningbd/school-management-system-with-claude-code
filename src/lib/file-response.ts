// The responses of the routes that serve stored files (/api/files/[id],
// /api/admission-files/[id]): the same safety headers on both. The type is
// the one found in the file's bytes when it was stored, and nosniff keeps
// the browser from guessing another.

/**
 * The Content-Disposition of a document download. The stored name is what
 * the browser sent: only plain characters go in the quoted fallback, and the
 * full name goes in filename* (RFC 6266), so no header can be broken.
 */
export function attachmentDisposition(originalName: string): string {
  const fallback =
    originalName.replace(/[^A-Za-z0-9 ._()-]/g, "_").trim() || "document";
  // encodeURIComponent leaves ' ( ) * as they are; filename* may not have them.
  const encoded = encodeURIComponent(originalName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/** A short text answer (401, 403, 404) that is never cached. */
export function plainResponse(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

/** A stored file: shown in the page (a photo) or downloaded (a document). */
export function storedFileResponse(
  bytes: Uint8Array<ArrayBuffer>,
  file: { mimeType: string; originalName: string },
  download: boolean,
): Response {
  return new Response(bytes, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": download
        ? attachmentDisposition(file.originalName)
        : "inline",
      "X-Content-Type-Options": "nosniff",
      // The browser may keep it; shared caches may not. A replaced file gets
      // a new id, so a kept copy is never stale.
      "Cache-Control": "private",
    },
  });
}
