// A-04 Shift (PRD §4.3): the admin-only name + status page, without row
// checkboxes or bulk delete.
import { nameStatusChecklist } from "./name-status-checklist";

nameStatusChecklist({
  title: "Shift",
  singular: "shift",
  plural: "shifts",
  path: "/admin/academic/shifts",
  table: "shift",
  selectable: false,
  navLabel: "Shifts",
});
