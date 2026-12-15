import { RecordsTable } from "./records-table";

// Result tab (Student Details Result.png). Marks come with the Examination
// module; until then the table is empty and the per-exam totals are left
// out. With it, this tab shows one table per exam of the working session.
export function ResultTab() {
  return (
    <RecordsTable
      title="Results"
      columns={[
        { header: "Subject Code" },
        { header: "Subject Name" },
        { header: "Type" },
        { header: "Mark", className: "text-right" },
        { header: "Grade", className: "text-center" },
      ]}
    />
  );
}
