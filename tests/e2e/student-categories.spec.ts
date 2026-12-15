// A-33 Student Category (PRD §4.3, Student Category 2.png): the admin-only
// name + status page under Student Info, titled "Category List", with an
// "SL" column and no row checkboxes or bulk delete.
import { nameStatusChecklist } from "./name-status-checklist";

nameStatusChecklist({
  title: "Student Category",
  pageTitle: "Category List",
  singular: "student category",
  plural: "student categories",
  path: "/admin/students/categories",
  table: "student_category",
  selectable: false,
  serialLabel: "SL",
  navGroup: "Student Info",
  navLabel: "Student Category",
});
