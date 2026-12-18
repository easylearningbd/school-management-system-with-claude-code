import { Badge } from "@/components/ui/badge";
import { STUDENT_HOMEWORK_MESSAGES as M } from "../rules";

// The Status cell of Student Dashboard/Homework 2.png: a red "Not Submitted
// Yet", or a green "Submitted" with "Evaluated Marks:" below it (and the
// marks once given). Also on the homework's own page.

export function SubmissionStatus({
  submitted,
  evaluatedMarks,
}: {
  submitted: boolean;
  evaluatedMarks: string | null;
}) {
  if (!submitted) return <Badge tone="danger">{M.notSubmitted}</Badge>;
  return (
    <span className="flex flex-col items-start gap-1">
      <Badge tone="success">{M.submitted}</Badge>
      <span className="text-sm text-muted-foreground">
        {M.evaluatedMarks}
        {evaluatedMarks === null ? null : ` ${evaluatedMarks}`}
      </span>
    </span>
  );
}
