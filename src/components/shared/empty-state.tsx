import { Inbox } from "lucide-react";
import { Icon } from "@/components/ui/icon";

export const EMPTY_TITLE = "No Data Available";
export const EMPTY_MESSAGE = "Please Add New Entity Regarding This Table";

// A list with no rows (PRD §4.1, §8.4), drawn as in empty-table.html. An
// empty message leaves the second line out (the class routine's prompts).
export function EmptyState({
  title = EMPTY_TITLE,
  message = EMPTY_MESSAGE,
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 pt-14 pb-16 text-center">
      <span
        aria-hidden="true"
        className="inline-flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <Icon icon={Inbox} />
      </span>
      <p className="text-lg font-semibold text-heading">{title}</p>
      {message ? (
        <p className="max-w-[420px] text-sm text-muted-foreground">{message}</p>
      ) : null}
    </div>
  );
}
