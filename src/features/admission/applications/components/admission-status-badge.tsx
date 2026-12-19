import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ADMISSION_STATUS_LABEL, type AdmissionStatus } from "../../rules";

const TONE: Record<AdmissionStatus, BadgeTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

/** An application's status: Pending yellow, Approved green, Rejected red. */
export function AdmissionStatusBadge({ status }: { status: AdmissionStatus }) {
  return <Badge tone={TONE[status]}>{ADMISSION_STATUS_LABEL[status]}</Badge>;
}
