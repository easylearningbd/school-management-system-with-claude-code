// Serves an online application's photo or document (A-35): to admins only.
// 401 signed out, 403 any other role, 404 unknown. The type is the one found
// in the file's bytes when it was stored. Photos open in the page; the
// document is always downloaded, with its original name.
import { findAdmissionFile } from "@/features/admission/applications/queries";
import { admissionFileIsDownload } from "@/features/admission/rules";
import {
  plainResponse as plain,
  storedFileResponse,
} from "@/lib/file-response";
import { getCurrentUser } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { readStoredFile } from "@/lib/uploads";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/admission-files/[id]">,
): Promise<Response> {
  const current = await getCurrentUser();
  if (!current) return plain(401, "Sign in to see this file.");
  if (current.user.role !== "admin") {
    return plain(403, "You can't see this file.");
  }

  const id = parseRecordId((await params).id);
  const file = id === null ? null : await findAdmissionFile(id);
  if (!file) return plain(404, "File not found.");

  const bytes = await readStoredFile(file.storageKey);
  if (!bytes) {
    console.error("[admission-files] a file row has no file on disk:", {
      id: file.id,
    });
    return plain(404, "File not found.");
  }
  return storedFileResponse(bytes, file, admissionFileIsDownload(file.kind));
}
