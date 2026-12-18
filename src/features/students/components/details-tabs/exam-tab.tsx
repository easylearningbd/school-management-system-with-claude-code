import { studentExamAssigns } from "@/features/examination/results/queries";
import { ExamAssignsTable } from "./exam-result-tables";
import { RecordsTable } from "./records-table";
import type { DetailsTabProps } from "./types";

// Exam tab (A-55, T-18): the exam assigns of the student's class and section
// in the working session (A-21), as the Exam Assign list shows them. Not
// enrolled, or nothing assigned yet: the empty table.
export async function ExamTab({ studentId, sessionId }: DetailsTabProps) {
  const rows = await studentExamAssigns(studentId, sessionId);
  if (rows.length > 0) return <ExamAssignsTable rows={rows} />;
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
