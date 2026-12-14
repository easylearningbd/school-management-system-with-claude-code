import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL, type RecordStatusValue } from "@/lib/name-status";

/** A record's status: green dot "Active", grey "Inactive" (PRD §4.1). */
export function StatusPill({ status }: { status: RecordStatusValue }) {
  return (
    <Badge tone={status === "ACTIVE" ? "success" : "neutral"}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
