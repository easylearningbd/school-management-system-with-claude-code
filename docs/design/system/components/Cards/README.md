# Cards

Base card, KPI stat card and list cards.

`npx shadcn@latest add card`; Card `rounded-xl border bg-card py-6 shadow-card`, header with `CardTitle` (18/28 semibold Plus Jakarta), `CardDescription` and `CardAction` top-right, footer divided by a border. Stat card: label (`text-sm text-muted-foreground`), number in `kpi` with `tabular-nums`, sub-label, a 40 px icon tile tinted `bg-{tone}-bg text-{tone}-text` (or `primary-soft/link` for brand), optional trend in success/danger text with `TrendingUp/Down`. Clickable cards lift on hover (`shadow-lg`) and show the focus ring. Loading uses skeletons in the same layout.
