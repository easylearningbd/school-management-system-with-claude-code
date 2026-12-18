"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { SearchBox } from "@/components/shared/search-box";
import { StatusPill } from "@/components/shared/status-pill";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import {
  type HomeworkEditorRole,
  QUESTION_NOUNS,
  questionEditPath,
} from "../../entities";
import { QUESTION_TEXT_MAX } from "../../rules";
import type { QuestionRow } from "../schemas";

// A-29 Question List (Question List 2.png): SL, Question Group, Question
// Type, Question, Mark, Status, Action, with "Enter Keyword" in the card's
// header. The widths follow the design; the question takes the rest.

const COLUMNS: DataTableColumn<QuestionRow>[] = [
  {
    key: "group",
    header: "Question Group",
    className: "w-[12%] wrap-anywhere",
    cell: (row) => row.groupName,
  },
  {
    key: "type",
    header: "Question Type",
    className: "w-[12%]",
    cell: (row) => row.typeLabel,
  },
  {
    key: "question",
    header: "Question",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.questionText,
  },
  {
    key: "mark",
    header: "Mark",
    className: "w-[6%]",
    cell: (row) => row.mark,
  },
  {
    key: "status",
    header: "Status",
    className: "w-[9%]",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

/** A question as its buttons name it: the start of its text. */
function shortName(row: QuestionRow): string {
  return row.questionText.length > 60
    ? `${row.questionText.slice(0, 57)}…`
    : row.questionText;
}

type QuestionListProps = {
  role: HomeworkEditorRole;
  list: ListPage<QuestionRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function QuestionList({ role, list, remove }: QuestionListProps) {
  return (
    <RecordList
      nouns={QUESTION_NOUNS}
      title="Question List"
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      rowName={shortName}
      editHref={(row) => questionEditPath(role, row.id)}
      remove={remove}
      tableClassName="min-w-[900px]"
      headerAction={
        <SearchBox label="Search questions" maxLength={QUESTION_TEXT_MAX} />
      }
    />
  );
}
