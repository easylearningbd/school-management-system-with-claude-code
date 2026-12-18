// A question's first line on the student's homework page: "1. What is …?"
// with its type and mark on the right.

/** "1. What is …?" with its type and mark on the right. */
export function QuestionHeading({
  number,
  text,
  typeLabel,
  mark,
  markText,
}: {
  number: number;
  text: string;
  typeLabel: string;
  mark: string;
  /** Instead of "Mark: 2", e.g. "Mark: 1 / 2". */
  markText?: string;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
      <p className="min-w-0 flex-1 font-medium wrap-anywhere text-heading">
        {number}. {text}
      </p>
      <p className="text-sm whitespace-nowrap text-muted-foreground">
        {typeLabel} · {markText ?? `Mark: ${mark}`}
      </p>
    </div>
  );
}
