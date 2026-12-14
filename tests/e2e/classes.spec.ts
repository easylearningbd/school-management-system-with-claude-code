// A-02 Class (PRD §4.3): the admin-only name + status page, with bulk delete.
import { nameStatusChecklist } from "./name-status-checklist";

nameStatusChecklist({
  title: "Class",
  singular: "class",
  plural: "classes",
  path: "/admin/academic/classes",
  table: "class",
  selectable: true,
  navLabel: "Classes",
});
