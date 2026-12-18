// Serves an uploaded file (PRD §8.1): only to a signed-in user that
// canViewFile() allows. 401 signed out, 404 unknown, 403 not allowed. The
// type is the one found in the file's bytes when it was stored. Photos open
// in the page; documents (homework files too) are always downloaded, never
// shown inline.
import { getHomeworkClassSection } from "@/features/students/enrollment";
import { canViewFile, getCurrentUser } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import {
  type ClassSectionInSession,
  findServedFile,
  readStoredFile,
  servedAsDownload,
  type ServedFile,
} from "@/lib/uploads";

/**
 * The Content-Disposition of a document download. The stored name is what
 * the browser sent: only plain characters go in the quoted fallback, and the
 * full name goes in filename* (RFC 6266), so no header can be broken.
 */
function attachmentDisposition(originalName: string): string {
  const fallback =
    originalName.replace(/[^A-Za-z0-9 ._()-]/g, "_").trim() || "document";
  // encodeURIComponent leaves ' ( ) * as they are; filename* may not have them.
  const encoded = encodeURIComponent(originalName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * For a student asking for a homework's document: the class-section they
 * get homework in, in that homework's session (canViewFile compares them).
 * Nobody else needs it.
 */
async function homeworkClassSection(
  user: { id: string; role: string },
  file: ServedFile,
): Promise<ClassSectionInSession | null> {
  const homework = file.use.homeworkDocument;
  if (user.role !== "student" || homework === null) return null;
  const found = await getHomeworkClassSection(user.id, homework.sessionId);
  return found ? { sessionId: homework.sessionId, ...found } : null;
}

function plain(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/files/[id]">,
): Promise<Response> {
  const current = await getCurrentUser();
  if (!current) return plain(401, "Sign in to see this file.");

  const id = parseRecordId((await params).id);
  const file = id === null ? null : await findServedFile(id);
  if (!file) return plain(404, "File not found.");
  const classSection = await homeworkClassSection(current.user, file);
  if (!canViewFile(current.user, file, classSection)) {
    return plain(403, "You can't see this file.");
  }

  const bytes = await readStoredFile(file.storageKey);
  if (!bytes) {
    console.error("[files] a file row has no file on disk:", { id: file.id });
    return plain(404, "File not found.");
  }
  return new Response(bytes, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": servedAsDownload(file.use)
        ? attachmentDisposition(file.originalName)
        : "inline",
      "X-Content-Type-Options": "nosniff",
      // The browser may keep it; shared caches may not. A replaced image
      // gets a new file id, so a kept copy is never stale.
      "Cache-Control": "private",
    },
  });
}
