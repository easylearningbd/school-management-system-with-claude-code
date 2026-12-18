// A-28 Question Group, shared by admins and teachers (OQ-11): the shared
// name + status page as Question Group 2.png draws it: title "Question
// Group", "Home > Homework > Question Group", "Add Question Group" on the
// left, the "Question Group" list (SL, Name, Status, Action) on the right.
// The page that renders it checks the role first.
import { NameStatusPage } from "@/components/shared/name-status-page";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  HOMEWORK_PATH,
  type HomeworkEditorRole,
  QUESTION_GROUP_NOUNS,
} from "@/features/homework/entities";
import type { SearchParams } from "@/lib/pagination";
import {
  createQuestionGroup,
  deleteQuestionGroup,
  updateQuestionGroup,
} from "../actions";
import { listQuestionGroups } from "../queries";

export async function QuestionGroupsPage({
  role,
  searchParams,
}: {
  role: HomeworkEditorRole;
  searchParams: SearchParams;
}) {
  const list = await listQuestionGroups(role, searchParams);
  return (
    <NameStatusPage
      nouns={QUESTION_GROUP_NOUNS}
      serialLabel="SL"
      nameWidth="w-[46%]"
      list={list}
      home={DASHBOARD_PATH[role]}
      trail={[{ label: "Homework", href: HOMEWORK_PATH[role] }]}
      actions={{
        create: createQuestionGroup,
        update: updateQuestionGroup,
        remove: deleteQuestionGroup,
      }}
    />
  );
}
