"use client";

import { FileChartColumn } from "lucide-react";
import { Card, CardHeader } from "@/components/shared/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ExamSheet } from "../queries";
import { ExamPapersTable, ExamSheetSummary, useExamPdf } from "./exam-sheet";

// S-05 Exam Routine, the result under the Filtering card: the student's own
// exam as the View modal shows it (Exam Routine View.png), and Download PDF,
// the same PDF the admin's list makes.

export function StudentExamRoutine({ sheet }: { sheet: ExamSheet }) {
  const pdf = useExamPdf();
  return (
    <Card>
      <CardHeader
        title="Exam Routine"
        action={
          <Button
            size="lg"
            icon={<Icon icon={FileChartColumn} size={16} />}
            loading={pdf.busy}
            loadingText="Preparing…"
            onClick={() => void pdf.download(sheet)}
          >
            Download PDF
          </Button>
        }
      />
      <div className="flex flex-col gap-5 p-6">
        <ExamSheetSummary sheet={sheet} />
        <div className="overflow-hidden rounded-xl border border-border">
          <ExamPapersTable sheet={sheet} />
        </div>
      </div>
      {pdf.sheet}
    </Card>
  );
}
