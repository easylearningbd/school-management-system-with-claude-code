// Reads for A-18 Exam Type. Callers check the role first. Exam routine and
// exam assign will add the list of active exam types they offer.
import "server-only";
import { listNameStatus, type NameStatusList } from "@/lib/name-status-crud";
import type { SearchParams } from "@/lib/pagination";
import { EXAM_TYPES } from "./resource";

export function listExamTypes(params: SearchParams): Promise<NameStatusList> {
  return listNameStatus(EXAM_TYPES, params);
}
