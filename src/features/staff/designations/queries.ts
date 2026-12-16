// Reads for A-50 Designation. Callers check the role first. The Staff form
// will add the list of active designations it offers.
import "server-only";
import { listNameStatus, type NameStatusList } from "@/lib/name-status-crud";
import type { SearchParams } from "@/lib/pagination";
import { DESIGNATIONS } from "./resource";

export function listDesignations(
  params: SearchParams,
): Promise<NameStatusList> {
  return listNameStatus(DESIGNATIONS, params);
}
