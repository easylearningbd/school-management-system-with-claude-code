import { RecordsTable } from "./records-table";

// Exam tab (Student Details Exam.png): the exams of the student's class and
// section. Empty until the Examination module is built.
export function ExamTab() {
  return (
    <RecordsTable
      title="Exams"
      tableClassName="min-w-200"
      columns={[
        { header: "Exam Title" },
        { header: "Class (Section)" },
        { header: "Subjects" },
        { header: "Total Mark", className: "text-right" },
        { header: "Mark Distribution" },
      ]}
    />
  );
}
