// Reads for A-28 Question Group. Callers check the role first.
import "server-only";
import type { HomeworkEditorRole } from "@/features/homework/entities";
import { listNameStatus, type NameStatusList } from "@/lib/name-status-crud";
import type { SearchParams } from "@/lib/pagination";
import { questionGroupResource } from "./resource";

export function listQuestionGroups(
  role: HomeworkEditorRole,
  params: SearchParams,
): Promise<NameStatusList> {
  return listNameStatus(questionGroupResource(role), params);
}
