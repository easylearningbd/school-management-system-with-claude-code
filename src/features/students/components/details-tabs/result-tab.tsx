import { studentResults } from "@/features/examination/results/queries";
import { ExamResultTable } from "./exam-result-tables";
import { RecordsTable } from "./records-table";
import type { DetailsTabProps } from "./types";

// Result tab (A-55, T-18): one table per exam type of the working session
// with at least one of the student's marks in their class and section, and
// its Total, Percentage, GPA and Result under it (BR-E4/E5, computed on
// every load). Then the same for each class-section they left in the
// session through a promotion (A-34 SAME), titled "Final Exam: One (A)". A
// subject without marks shows "-"; until every subject has marks the
// result is "Incomplete", without a GPA. None: the empty table.
export async function ResultTab({ studentId, sessionId }: DetailsTabProps) {
  const results = await studentResults(studentId, sessionId);
  if (results.length > 0) {
    return (
      <div className="flex flex-col gap-8">
        {results.map((result) => (
          <ExamResultTable key={result.key} result={result} />
        ))}
      </div>
    );
  }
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
