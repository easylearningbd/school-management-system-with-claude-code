// Reads for the academic setup pages. Callers check the role first.
import "server-only";
import { listNameStatus, type NameStatusList } from "@/lib/name-status-crud";
import type { SearchParams } from "@/lib/pagination";
import { CLASSES, SECTIONS, SHIFTS } from "./resources";

export function listClasses(params: SearchParams): Promise<NameStatusList> {
  return listNameStatus(CLASSES, params);
}

export function listSections(params: SearchParams): Promise<NameStatusList> {
  return listNameStatus(SECTIONS, params);
}

export function listShifts(params: SearchParams): Promise<NameStatusList> {
  return listNameStatus(SHIFTS, params);
}
