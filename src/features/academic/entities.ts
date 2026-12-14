// Academic setup pages built so far (PRD §4.3, §5.2). Plain data, so the
// sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const ACADEMIC_PATH = {
  classes: "/admin/academic/classes",
  sections: "/admin/academic/sections",
  shifts: "/admin/academic/shifts",
  classSetup: "/admin/academic/class-setup",
  subjects: "/admin/academic/subjects",
  classRooms: "/admin/academic/class-rooms",
} as const;

export const CLASS_NOUNS: RecordNouns = {
  singular: "class",
  plural: "classes",
  title: "Class",
};

export const SECTION_NOUNS: RecordNouns = {
  singular: "section",
  plural: "sections",
  title: "Section",
};

export const SHIFT_NOUNS: RecordNouns = {
  singular: "shift",
  plural: "shifts",
  title: "Shift",
};

export const CLASS_SETUP_NOUNS: RecordNouns = {
  singular: "class setup",
  plural: "class setups",
  title: "Class Setup",
};

export const SUBJECT_NOUNS: RecordNouns = {
  singular: "subject",
  plural: "subjects",
  title: "Subject",
};

export const CLASS_ROOM_NOUNS: RecordNouns = {
  singular: "class room",
  plural: "class rooms",
  title: "Class Room",
};
