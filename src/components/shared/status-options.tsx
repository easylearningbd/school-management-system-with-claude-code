import { RECORD_STATUSES, STATUS_LABEL } from "@/lib/record";

/** The options of every Status select: Active, Inactive. */
export function StatusOptions() {
  return RECORD_STATUSES.map((status) => (
    <option key={status} value={status}>
      {STATUS_LABEL[status]}
    </option>
  ));
}
