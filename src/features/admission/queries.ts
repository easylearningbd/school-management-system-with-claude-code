// Reads for P-03 Online Admission: what the public form offers, and the
// same checks again when it is sent (BR-O1). No role: the page and its
// action are public, and nothing here reads an application.
import "server-only";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { prisma } from "@/lib/db";
import { offeredSessions } from "./rules";
import type { AdmissionChoice, AdmissionChoices } from "./schemas";

/** The sessions open for admission, oldest first; none when closed. */
export async function offeredAdmissionSessions(): Promise<AdmissionChoice[]> {
  const sessions = await prisma.academicSession.findMany({
    select: { id: true, name: true, isCurrent: true, status: true },
  });
  return offeredSessions(sessions).map((session) => ({
    id: session.id,
    label: session.name,
  }));
}

/**
 * The form's choices, or null when admissions are closed (no current
 * session): the sessions offered, the active classes of an active Class
 * Setup with their active sections (a class with none is left out), and
 * the active shifts.
 */
export async function getAdmissionChoices(): Promise<AdmissionChoices | null> {
  const sessions = await offeredAdmissionSessions();
  if (sessions.length === 0) return null;
  const [classes, shifts] = await Promise.all([
    classSectionChoices(),
    prisma.shift.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return {
    sessions,
    classes: classes.filter((choice) => choice.sections.length > 0),
    shifts: shifts.map((shift) => ({ id: shift.id, label: shift.name })),
  };
}

/**
 * BR-A1 for a visitor's choice: "class" when the class is not active or has
 * no active Class Setup, "section" when the section is not active or not
 * linked to it, null when both are fine.
 */
export async function admissionPlaceProblem(
  classId: number,
  sectionId: number,
): Promise<"class" | "section" | null> {
  const setup = await prisma.classSetup.findFirst({
    where: { classId, status: "ACTIVE", class: { status: "ACTIVE" } },
    select: { id: true },
  });
  if (!setup) return "class";
  const link = await prisma.classSetupSection.findFirst({
    where: {
      classSetupId: setup.id,
      sectionId,
      section: { status: "ACTIVE" },
    },
    select: { sectionId: true },
  });
  return link ? null : "section";
}

export async function shiftIsActive(shiftId: number): Promise<boolean> {
  const shift = await prisma.shift.findFirst({
    where: { id: shiftId, status: "ACTIVE" },
    select: { id: true },
  });
  return shift !== null;
}
