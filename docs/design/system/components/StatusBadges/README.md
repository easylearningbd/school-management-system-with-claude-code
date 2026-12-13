# StatusBadges

Every status in the product mapped to one of six tones, shown as a pill with an optional dot.

`inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium` + `border-{tone}-border bg-{tone}-bg text-{tone}-text`; neutral is `border-border bg-muted text-foreground`. Map statuses with `statusTone` (Active/Approved/Paid/Present/Pass/Published → success; Pending/Unpaid/Late → warning; Rejected/Overdue/Absent/Fail → danger; Partial/Half day → info; Leave → leave; Inactive/Draft → neutral) and `homeworkTone` (Pending neutral, Submitted info, Late warning, Evaluated success). Always render the word.
