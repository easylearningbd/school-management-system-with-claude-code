// A-03 Section (PRD §4.3): the admin-only name + status page, with bulk delete.
import { nameStatusChecklist } from "./name-status-checklist";

nameStatusChecklist({
  title: "Section",
  singular: "section",
  plural: "sections",
  path: "/admin/academic/sections",
  table: "section",
  selectable: true,
  navLabel: "Sections",
});
