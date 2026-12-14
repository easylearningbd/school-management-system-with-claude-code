// Academic setup pages built so far (PRD §4.3, §5.2). Plain data, so the
// sidebar, the pages and client components can all use it.
import type { NameStatusNouns } from "@/lib/name-status";

export const ACADEMIC_PATH = {
  classes: "/admin/academic/classes",
  sections: "/admin/academic/sections",
  shifts: "/admin/academic/shifts",
} as const;

export const CLASS_NOUNS: NameStatusNouns = {
  singular: "class",
  plural: "classes",
  title: "Class",
};

export const SECTION_NOUNS: NameStatusNouns = {
  singular: "section",
  plural: "sections",
  title: "Section",
};

export const SHIFT_NOUNS: NameStatusNouns = {
  singular: "shift",
  plural: "shifts",
  title: "Shift",
};
