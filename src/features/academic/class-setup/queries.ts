// Reads for the Class Setup pages (A-05, A-06). Callers check the role first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { ACADEMIC_PATH } from "../entities";
import { choiceLabel } from "./rules";
import type {
  ClassSetupOptions,
  ClassSetupRecord,
  ClassSetupRow,
} from "./schemas";

/** One page of setups, newest first (as Class Setup.png lists them). */
export function listClassSetups(
  searchParams: SearchParams,
): Promise<ListPage<ClassSetupRow>> {
  return listPage(
    ACADEMIC_PATH.classSetup,
    searchParams,
    () => prisma.classSetup.count(),
    async ({ skip, take }) => {
      const setups = await prisma.classSetup.findMany({
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          status: true,
          class: { select: { name: true } },
          sections: {
            orderBy: { section: { name: "asc" } },
            select: { section: { select: { id: true, name: true } } },
          },
        },
      });
      return setups.map((setup) => ({
        id: setup.id,
        className: setup.class.name,
        status: setup.status,
        sections: setup.sections.map((link) => link.section),
      }));
    },
  );
}

/** The setup an edit page opens, or null when there is none with this id. */
export async function getClassSetup(
  id: number,
): Promise<ClassSetupRecord | null> {
  const setup = await prisma.classSetup.findUnique({
    where: { id },
    select: {
      id: true,
      classId: true,
      status: true,
      sections: { select: { sectionId: true } },
    },
  });
  if (!setup) return null;
  return {
    id: setup.id,
    classId: setup.classId,
    status: setup.status,
    sectionIds: setup.sections.map((link) => link.sectionId),
  };
}

/**
 * The form's choices. Classes: the active ones without a setup, in the Class
 * page's order, plus the edited setup's own class. Sections: the active ones
 * by name, plus any inactive one the edited setup still has (BR-G2).
 */
export async function classSetupOptions(
  editing: ClassSetupRecord | null,
): Promise<ClassSetupOptions> {
  const available = { status: "ACTIVE", classSetup: { is: null } } as const;
  const [classes, sections] = await Promise.all([
    prisma.schoolClass.findMany({
      where: editing ? { OR: [available, { id: editing.classId }] } : available,
      orderBy: { id: "asc" },
      select: { id: true, name: true, status: true },
    }),
    prisma.section.findMany({
      where: editing
        ? { OR: [{ status: "ACTIVE" }, { id: { in: editing.sectionIds } }] }
        : { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
  ]);
  const choice = (row: {
    id: number;
    name: string;
    status: "ACTIVE" | "INACTIVE";
  }) => ({
    id: row.id,
    label: choiceLabel(row.name, row.status),
  });
  return { classes: classes.map(choice), sections: sections.map(choice) };
}

/**
 * The Class → Section choices of every form that picks a class-section
 * (ClassSectionSelect): the active classes with an active Class Setup, in
 * the Class page's order, each with its active linked sections by name
 * (BR-A1, BR-G2). `keep` is the pair a record already has: it stays
 * offered, marked "(Inactive)" if it became inactive, but no other section
 * is offered for a class whose setup is no longer active.
 */
export async function classSectionChoices(keep?: {
  classId: number;
  sectionId: number;
}): Promise<ClassSectionChoice[]> {
  const available = {
    status: "ACTIVE",
    classSetup: { is: { status: "ACTIVE" } },
  } as const;
  const [classes, keptSection] = await Promise.all([
    prisma.schoolClass.findMany({
      where: keep ? { OR: [available, { id: keep.classId }] } : available,
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        status: true,
        classSetup: {
          select: {
            status: true,
            sections: {
              where: { section: { status: "ACTIVE" } },
              orderBy: { section: { name: "asc" } },
              select: { section: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
    keep
      ? prisma.section.findUnique({
          where: { id: keep.sectionId },
          select: { id: true, name: true, status: true },
        })
      : null,
  ]);
  return classes.map((schoolClass) => {
    const setup = schoolClass.classSetup;
    const open = schoolClass.status === "ACTIVE" && setup?.status === "ACTIVE";
    const sections = open
      ? setup.sections.map(({ section }) => ({
          id: section.id,
          label: section.name,
          name: section.name,
        }))
      : [];
    if (
      keptSection &&
      schoolClass.id === keep?.classId &&
      !sections.some((section) => section.id === keptSection.id)
    ) {
      sections.push({
        id: keptSection.id,
        label: choiceLabel(keptSection.name, keptSection.status),
        name: keptSection.name,
      });
      sections.sort((a, b) => a.name.localeCompare(b.name));
    }
    return {
      id: schoolClass.id,
      label: choiceLabel(schoolClass.name, schoolClass.status),
      sections: sections.map(({ id, label }) => ({ id, label })),
    };
  });
}
