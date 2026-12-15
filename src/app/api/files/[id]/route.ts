// Serves an uploaded file (PRD §8.1): only to a signed-in user that
// canViewFile() allows. 401 signed out, 404 unknown, 403 not allowed. The
// type is the one found in the file's bytes when it was stored.
import { canViewFile, getCurrentUser } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { findServedFile, readStoredFile } from "@/lib/uploads";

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
  if (!canViewFile(current.user, file)) {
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
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      // The browser may keep it; shared caches may not. A replaced image
      // gets a new file id, so a kept copy is never stale.
      "Cache-Control": "private",
    },
  });
}
