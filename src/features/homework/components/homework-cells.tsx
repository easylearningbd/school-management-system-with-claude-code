import { Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { fileUrl } from "@/lib/file-type";
import type { HomeworkTypeValue } from "../rules";

// Cells the homework lists share (Homework 2.png, Student Dashboard/
// Homework 2.png): the Type badge and the Document column.

/** "Documents" neutral, "Quiz" in the primary colour. */
export function HomeworkTypeBadge({
  type,
  label,
}: {
  type: HomeworkTypeValue;
  label: string;
}) {
  return <Badge tone={type === "QUIZ" ? "primary" : "neutral"}>{label}</Badge>;
}

/**
 * The teacher's file as a download link (/api/files/<id> checks who asks),
 * or "—" for none. `name` names the homework for screen readers.
 */
export function HomeworkDocumentLink({
  document,
  name,
}: {
  document: { id: number; name: string } | null;
  name: string;
}) {
  if (!document) return <span aria-label="No document">—</span>;
  return (
    <a
      href={fileUrl(document.id)}
      aria-label={`Download the document of ${name}`}
      title={document.name}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Icon icon={Download} size={16} />
      Download
    </a>
  );
}
