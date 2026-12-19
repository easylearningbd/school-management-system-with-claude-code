import { Badge } from "@/components/ui/badge";
import { fileUrl } from "@/lib/file-type";
import { LEAVE_STATUS_INFO, type LeaveStatus } from "../rules";
import type { LeaveAttachment } from "../schemas";

// The cells every leave request list shares (Leave Request 2.png, Student
// Leave Request 2.png): the status badge and the attachment link.

/** PENDING yellow, APPROVED green, REJECTED red. */
export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const info = LEAVE_STATUS_INFO[status];
  return <Badge tone={info.tone}>{info.badge}</Badge>;
}

/**
 * "View", which opens the attachment through /api/files (admins and the
 * requesting student only), or "No Attachment".
 */
export function LeaveAttachmentLink({
  attachment,
  name,
}: {
  attachment: LeaveAttachment | null;
  /** How the request is named to a screen reader: "Emily Parker's leave request". */
  name: string;
}) {
  if (!attachment) {
    return <span className="text-muted-foreground">No Attachment</span>;
  }
  return (
    <a
      href={fileUrl(attachment.id)}
      aria-label={`View the attachment of ${name}`}
      title={attachment.name}
      className="text-sm font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      View
    </a>
  );
}
