// Serves an uploaded file (PRD §8.1): only to a signed-in user that
// canViewFile() allows. 401 signed out, 404 unknown, 403 not allowed. The
// type is the one found in the file's bytes when it was stored. Photos open
// in the page; documents (homework files too) are always downloaded, never
// shown inline.
import { getHomeworkClassSection } from "@/features/students/enrollment";
import {
  plainResponse as plain,
  storedFileResponse,
} from "@/lib/file-response";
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
  return storedFileResponse(bytes, file, servedAsDownload(file.use));
}
