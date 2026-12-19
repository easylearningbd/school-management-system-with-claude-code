"use server";

// P-03 Online Admission: the ONLY public mutation of the app, so it has no
// requireRole on purpose. Everything a visitor sends is checked here again:
// the schema, the rate limit (BR-O3), and that the session, class, section
// and shift are ones the form offers (BR-O1, BR-A1). It never logs the
// form's data or the sender's IP.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { fieldErrorsOf } from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate, todayAtSchool } from "@/lib/format";
import { removeStoredFiles, type StoredFile, storeFiles } from "@/lib/uploads";
import { ADMISSION_PATH } from "./entities";
import {
  admissionPlaceProblem,
  offeredAdmissionSessions,
  shiftIsActive,
} from "./queries";
import {
  ADMISSION_MESSAGES as M,
  admissionYear,
  type AdmissionFileKind,
  clientIp,
  HONEYPOT_FIELD,
  isRateLimited,
} from "./rules";
import {
  checkAdmissionFiles,
  hashIp,
  nextApplicationNo,
  recentApplicationCount,
} from "./save";
import {
  admissionInputFrom,
  admissionSchema,
  type AdmissionValues,
} from "./schemas";

type Submitted = ActionResult<{ applicationNo: string }>;

function refused(fieldErrors: FieldErrors): Submitted {
  return { ok: false, error: M.checkFields, fieldErrors };
}

/**
 * BR-O1: the session is one the form offers, the class and section are
 * linked in an active Class Setup, and the shift (if any) is active.
 */
async function choiceProblem(
  values: AdmissionValues,
): Promise<Submitted | null> {
  const sessions = await offeredAdmissionSessions();
  if (!sessions.some((session) => session.id === values.sessionId)) {
    return refused({ sessionId: M.sessionUnavailable });
  }
  const place = await admissionPlaceProblem(values.classId, values.sectionId);
  if (place === "class") return refused({ classId: M.classUnavailable });
  if (place === "section") return refused({ sectionId: M.sectionUnavailable });
  if (values.shiftId !== null && !(await shiftIsActive(values.shiftId))) {
    return refused({ shiftId: M.shiftUnavailable });
  }
  return null;
}

/** The application's columns, as the database stores them. */
function applicationData(values: AdmissionValues, submittedIpHash: string) {
  return {
    sessionId: values.sessionId,
    classId: values.classId,
    sectionId: values.sectionId,
    shiftId: values.shiftId,
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email,
    dateOfBirth: fromIsoDate(values.dateOfBirth),
    gender: values.gender,
    religion: values.religion,
    placeOfBirth: values.placeOfBirth,
    nationality: values.nationality,
    spokenLanguage: values.spokenLanguage,
    residenceAddress: values.residenceAddress,
    attendedPreviously: values.attendedPreviously,
    previousSchoolName: values.previousSchoolName,
    documentName: values.documentName,
    guardianName: values.guardianName,
    guardianPhone: values.guardianPhone,
    guardianProfession: values.guardianProfession,
    fatherName: values.fatherName,
    fatherPhone: values.fatherPhone,
    fatherNationality: values.fatherNationality,
    fatherProfession: values.fatherProfession,
    motherName: values.motherName,
    motherPhone: values.motherPhone,
    motherProfession: values.motherProfession,
    status: "PENDING" as const,
    submittedIpHash,
  };
}

type StoredUpload = { kind: AdmissionFileKind } & StoredFile;

/**
 * One transaction: the year's next number, then the application (PENDING)
 * with its file rows. Tried once more on a unique clash: two first
 * applications of a year racing to create the year's counter.
 */
async function saveApplication(
  data: ReturnType<typeof applicationData>,
  uploads: readonly StoredUpload[],
  year: number,
): Promise<string> {
  for (const lastTry of [false, true]) {
    try {
      return await prisma.$transaction(async (tx) => {
        const applicationNo = await nextApplicationNo(tx, year);
        await tx.onlineAdmission.create({
          data: {
            ...data,
            applicationNo,
            files: { create: uploads.map((upload) => ({ ...upload })) },
          },
          select: { id: true },
        });
        return applicationNo;
      });
    } catch (error) {
      if (lastTry || prismaCode(error) !== "P2002") throw error;
    }
  }
  // Not reached: the last try returns or throws.
  throw new Error("saveApplication: no try left");
}

export async function submitOnlineAdmission(
  formData: unknown,
): Promise<Submitted> {
  if (!(formData instanceof FormData))
    return { ok: false, error: M.sendFailed };

  // a. A bot filled the hidden field: answer "sent", save and number nothing.
  const trap = formData.get(HONEYPOT_FIELD);
  if (typeof trap === "string" && trap.trim() !== "") return { ok: true };

  // b. The same schema as the form.
  const parsed = await admissionSchema.safeParseAsync(
    admissionInputFrom(formData),
  );
  if (!parsed.success) return refused(fieldErrorsOf(parsed.error));
  const values = parsed.data;

  let stored: StoredUpload[] = [];
  try {
    // c. At most 5 saved applications per connection per hour (BR-O3).
    const requestHeaders = await headers();
    const ipHash = hashIp(clientIp((name) => requestHeaders.get(name)));
    if (isRateLimited(await recentApplicationCount(ipHash, new Date()))) {
      return { ok: false, error: M.tooMany };
    }

    // d. The choices, then the files' bytes.
    const problem = await choiceProblem(values);
    if (problem) return problem;
    const checked = await checkAdmissionFiles(values);
    if (!checked.ok) return refused({ [checked.field]: checked.error });

    // e. Store the files, then save; on any failure the files go again.
    const files = await storeFiles(checked.uploads.map(({ file }) => file));
    stored = files.map((file, index) => ({
      ...file,
      // `!`: storeFiles returns one stored file per upload, in order.
      kind: checked.uploads[index]!.kind,
    }));
    const applicationNo = await saveApplication(
      applicationData(values, ipHash),
      stored,
      admissionYear(todayAtSchool()),
    );

    // f. The admin's list shows it at once.
    revalidatePath(ADMISSION_PATH.list);
    return { ok: true, data: { applicationNo } };
  } catch (error) {
    await removeStoredFiles(stored);
    logActionError("submit online admission", error);
    return { ok: false, error: M.sendFailed };
  }
}
