// A-29 Question List and A-30 Question Create / Edit, one set of pages for
// admins and teachers (OQ-11: teachers manage questions exactly like
// admins). Each route checks its own role and renders one of these.
import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import {
  HOMEWORK_PATH,
  type HomeworkEditorRole,
  questionNewPath,
} from "../../entities";
import { createQuestion, deleteQuestion, updateQuestion } from "../actions";
import {
  getQuestionForEdit,
  listQuestions,
  questionGroupChoices,
} from "../queries";
import { QuestionForm } from "./question-form";
import { QuestionList } from "./question-list";

/** Question List 2.png: newest first; ?q= searches question and group. */
export async function QuestionListPage({
  role,
  searchParams,
}: {
  role: HomeworkEditorRole;
  searchParams: SearchParams;
}) {
  const list = await listQuestions(role, searchParams);
  return (
    <>
      <PageHeader
        title="Question List"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Homework", href: HOMEWORK_PATH[role] },
          { label: "Question List" },
        ]}
        actions={
          <ButtonLink
            href={questionNewPath(role)}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Question
          </ButtonLink>
        }
      />
      <QuestionList role={role} list={list} remove={deleteQuestion} />
    </>
  );
}

/** Question Create 2.png. */
export async function NewQuestionPage({ role }: { role: HomeworkEditorRole }) {
  const groups = await questionGroupChoices();
  return (
    <QuestionForm
      role={role}
      question={null}
      groups={groups}
      save={createQuestion}
    />
  );
}

/** The add form, filled in; an id that is not a question shows 404. */
export async function EditQuestionPage({
  role,
  id: rawId,
}: {
  role: HomeworkEditorRole;
  id: string;
}) {
  const id = parseRecordId(rawId);
  if (id === null) notFound();
  const question = await getQuestionForEdit(id);
  if (!question) notFound();
  const groups = await questionGroupChoices(question.questionGroupId);
  return (
    <QuestionForm
      role={role}
      question={question}
      groups={groups}
      save={updateQuestion.bind(null, question.id)}
    />
  );
}
