Sunrise School is a school management system: an Admin, a Teacher and a Student portal plus a public website. The idea is *a new day of learning* — a warm sunrise over a calm dawn sky. The product should feel warm, optimistic, trustworthy, organized and calm: professional, never childish. Build everything from the tokens below with Tailwind CSS v4, shadcn/ui, Lucide and Recharts in Next.js (App Router).

## Voice

- Write in sentence case everywhere: page titles, buttons, labels, table headers. "Add student", "Fee collection", "Date of birth" — not "Add Student".
- Start buttons with a verb and name the thing: "Save student", "Mark attendance", "Download routine". Avoid "Submit" and "OK".
- Speak plainly and kindly to students, guardians and staff: "38 of 41 students are present today." Never blame: "We couldn't save this. Check the highlighted fields."
- Placeholders show an example, never the label again and never needed information: label "Admission number", placeholder "e.g. 2026-0142".
- No emoji, no exclamation marks in the product UI, no cartoon illustrations. Warmth comes from color, type and words, not decoration.
- Write numbers with separators and tabular figures: "1,248 students", "12,500.00". Dates as "05 Dec 2026"; times as "08:00".

## Logo

- Use `assets/Logos/sunrise-school-logo.svg` on light surfaces and `sunrise-school-logo-white.svg` on the sidebar and in dark mode. Use `sunrise-school-mark.svg` alone where the wordmark won't fit (the 76 px collapsed rail, app icons).
- The favicon is `favicon.svg` (orange mark on a Night Navy tile); ship `apple-icon.png` and `icon-512.png` beside it.
- Keep one sun radius of clear space on every side. Full logo at least 24 px tall; the mark at least 16 px.
- Never recolour the sun, set it in `sunrise-700`, stretch it, add effects, or retype the wordmark — the SVGs are outlined.

## Color

- Use role tokens in components, never raw hex and never a scale step where a role exists: `bg-background` for the app, `bg-card` for cards and tables, `bg-popover` for menus and dialogs; `text-heading`, `text-foreground` (body) and `text-muted-foreground`; `border-border` for containers and `border-input` for fields.
- Solid primary buttons are `bg-primary text-primary-foreground hover:bg-primary-hover` (Sunrise 700 / 800 in light, 500 / 400 with navy text in dark). Links are `text-link hover:text-link-hover`.
- Spend `brand` (#F97316) only on the logo sun, the active-nav indicator, the focus ring and chart series 1. Never set text in it on a light surface.
- Show selection with `bg-primary-soft` and `text-link` (selected rows, active filter chips).
- Show state with the five semantic families — `success`, `warning`, `danger`, `info`, `leave` — as `bg-{state}-bg text-{state}-text border-{state}-border`, with the solid `bg-{state}` for dots, icons and progress. Always pair the color with the status word: "Present", "Late", "Absent", "Half day", "On leave".
- Never put white text on `warning`, `success` or `info` solids; white is fine on `danger`, `leave` and `destructive`.
- Paint every sidebar with the `sidebar-*` tokens: `bg-sidebar`, items `text-sidebar-foreground` with `text-sidebar-icon`, hover `bg-sidebar-accent`, active `bg-sidebar-active` + a 3 px `bg-sidebar-primary` left bar + `text-sidebar-active-foreground` + `text-sidebar-active-icon`, group labels `text-sidebar-label`.
- Assign chart series in order, `chart-1` to `chart-6`; gridlines `chart-grid` dashed, axis labels 12 px `chart-axis`. Always show a legend and labelled tooltips.
- In Tailwind v4 write `sunrise-*` and our `slate-*`: the framework's built-in `orange` and `slate` are oklch values that render differently from the pinned hex.
- Dark mode: `background` #020617, `card` #0F172A, `popover` #1E293B, `border` #1E293B, `input` #334155. The dark values of the semantic families, `primary-hover`, `primary-soft`, `link-hover`, `muted`, `placeholder`, `chart-grid` and `chart-axis` are derived from the same hue families (the brief pins light only); their usage notes say so.

## Typography

- Set headings in Plus Jakarta Sans (`font-display`) at 600/700/800 with `tracking-[-0.01em]`; set all UI and body text in Inter (`font-sans`) at 400/500/600.
- Pick a style by its role: `page-title` (24/32 bold) once per portal page, `section-title` (20/28) for form and page sections, `card-title` (18/28) for cards and dialogs, `ui` (14/20) for tables, inputs and nav, `ui-medium` for buttons, labels and table headers, `caption` (12/16) for timestamps and sublabels, `overline` (11 px uppercase, 0.08em) for sidebar group labels.
- On the website use `hero` (48/1.1, desktop), `h1` (36/40, mobile hero), `h2` (30/36) and `body` (16/24).
- Use `kpi` (30/36 bold) for stat-card numbers. Add `tabular-nums` to every table column of numbers, KPIs, marks and money.

## Layout and spacing

- Space on the 4 px grid with the `space-*` steps only: 8 inside controls, 16 between fields, 24 for card and page padding, 32 between page sections.
- The shell is a 264 px sidebar (76 px collapsed rail), a 64 px top bar and content padded 24 px (16 px on mobile) on a 12-column grid with 24 px gutters.
- Full-page forms stop at 960 px wide (`max-w-240`); lay their fields out four, three or two to a row on that grid.

## Shape and elevation

- `rounded-lg` (8 px) for buttons, inputs, selects and small cards; `rounded-xl` (12 px) for cards, dialogs, popovers and menus; `rounded-full` for badges, avatars and switches.
- Size controls exactly: buttons 32/36/40 px (sm/md/lg), inputs and selects 40 px, table header 44 px, table rows 52 px, avatars 32 px in tables, 36 px in the top bar, 96 px on profiles.
- Cards take `shadow-card` and a 1 px `border`; dropdowns `shadow-lg`; dialogs `shadow-xl`. Neutral shadows only — no colored shadows, gradients behind content, or background patterns.

## Iconography

- Use Lucide (`lucide-react`) only, outline, `strokeWidth={1.75}`: 16 px (`size-4`) in buttons, inputs and table actions, 20 px (`size-5`) in navigation.
- Icons inherit the text color beside them. Icon-only buttons get an `aria-label` and a tooltip.

## States and motion

- Every interactive element shows `ring-2 ring-ring ring-offset-2 ring-offset-background` on `:focus-visible`.
- Hover darkens in light (`primary-hover` is Sunrise 800) and brightens in dark (Sunrise 400).
- Transition hover and focus at 150 ms ease-out; open menus, popovers and dialogs at 200 ms ease-out; add `motion-reduce:transition-none` (the base stylesheet also zeroes durations for reduced motion).
- Keep every touch target at least 40 px, padding small icon buttons out to it.

## Accessibility

Meet WCAG 2.2 AA. Every text token's usage note names the surfaces it passes on. Five pinned values fall short and are kept exact as the brief asks; each is one token to change:

- `ring` #F97316 is 2.8:1 on white and 2.7:1 on `background` — under 3:1 for a focus indicator. `sunrise-600` (3.6:1) would pass.
- `placeholder` #94A3B8 is 2.6:1 on white, so placeholders never carry needed information.
- `input` borders (1.2:1 light, 1.7:1 dark) are under 3:1, so every field keeps a visible label.
- `sidebar-label` #64748B is 3.8:1 on the light-theme sidebar for 11 px text. `slate-400` (7.0:1) would pass.
- `muted-foreground` on `muted` is 4.3:1 in light; set text on `muted` in `foreground`.

## Components

The Components group holds a live spec for every UI part, each structured like its shadcn/ui counterpart (same `data-slot` names and variants) with these tokens swapped in. Build from those specs and their guidelines, and keep to these shared rules:

- States: hover changes fill or border only; focus-visible is the 2 px ring with a 2 px offset in the surface color (`ring-offset-card` on cards, `ring-offset-popover` in popovers, `ring-offset-sidebar` in the sidebar); active presses to `scale-[0.98]`; disabled is 50% opacity with no pointer events; loading shows a spinning `LoaderCircle`, sets `aria-busy` and turns the label into the ongoing verb; error sets `aria-invalid` (border `danger`) and shows an icon + words in `danger-text`.
- Where a variant needs a step no role token names, use the next existing token: secondary buttons hover to `input`, destructive buttons hover with `brightness-90`, skeletons pulse on `input`, overlays dim with `slate-950/60`.
- Controls are 40 px tall; checkbox corners are half of `radius-lg`; segmented tabs set inactive text in `foreground`, never `muted-foreground`, because muted text fails on `muted`.
- Map every status through the six badge tones (success, warning, danger, info, leave, neutral) using the `statusTone` and `homeworkTone` maps in the Status badges spec.
- Tooltips invert (`bg-heading text-card`); toasts, menus and popovers use the popover surface with `shadow-lg`; dialogs and sheets use `shadow-xl`.
- Print is always light and follows the Print primitives spec.

## Building it

Load the fonts with `next/font/google` (`Plus_Jakarta_Sans` weights 600–800 as `--font-plus-jakarta-sans`, `Inter` weights 400–600 as `--font-inter`) on `<html>`, toggle dark mode with a `.dark` class (next-themes, `attribute="class"`), and replace `app/globals.css` with:

```css
@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

:root {
  --background: #f8fafc;
  --card: #ffffff;
  --card-foreground: #334155;
  --popover: #ffffff;
  --popover-foreground: #334155;
  --heading: #0f172a;
  --foreground: #334155;
  --muted-foreground: #64748b;
  --placeholder: #94a3b8;
  --muted: #f1f5f9;
  --secondary: #f1f5f9;
  --secondary-foreground: #0f172a;
  --accent: #f1f5f9;
  --accent-foreground: #0f172a;
  --border: #e2e8f0;
  --input: #e2e8f0;
  --ring: #f97316;
  --brand: #f97316;
  --primary: #c2410c;
  --primary-hover: #9a3412;
  --primary-foreground: #ffffff;
  --primary-soft: #fff7ed;
  --link: #c2410c;
  --link-hover: #9a3412;
  --destructive: #dc2626;
  --destructive-foreground: #ffffff;
  --sidebar: #0f172a;
  --sidebar-foreground: #cbd5e1;
  --sidebar-icon: #94a3b8;
  --sidebar-accent: #1e293b;
  --sidebar-accent-foreground: #cbd5e1;
  --sidebar-active: #1e293b;
  --sidebar-active-foreground: #ffffff;
  --sidebar-active-icon: #fb923c;
  --sidebar-primary: #f97316;
  --sidebar-label: #64748b;
  --sidebar-border: #1e293b;
  --sidebar-ring: #f97316;
  --success-text: #047857;
  --success-bg: #ecfdf5;
  --success-border: #a7f3d0;
  --success: #059669;
  --warning-text: #b45309;
  --warning-bg: #fffbeb;
  --warning-border: #fde68a;
  --warning: #f59e0b;
  --danger-text: #b91c1c;
  --danger-bg: #fef2f2;
  --danger-border: #fecaca;
  --danger: #dc2626;
  --info-text: #0369a1;
  --info-bg: #f0f9ff;
  --info-border: #bae6fd;
  --info: #0284c7;
  --leave-text: #4338ca;
  --leave-bg: #eef2ff;
  --leave-border: #c7d2fe;
  --leave: #4f46e5;
  --chart-1: #f97316;
  --chart-2: #0ea5e9;
  --chart-3: #10b981;
  --chart-4: #6366f1;
  --chart-5: #f43f5e;
  --chart-6: #eab308;
  --chart-grid: #e2e8f0;
  --chart-axis: #64748b;
}

.dark {
  --background: #020617;
  --card: #0f172a;
  --card-foreground: #cbd5e1;
  --popover: #1e293b;
  --popover-foreground: #cbd5e1;
  --heading: #f1f5f9;
  --foreground: #cbd5e1;
  --muted-foreground: #94a3b8;
  --muted: #1e293b;
  --secondary: #1e293b;
  --secondary-foreground: #f1f5f9;
  --accent: #1e293b;
  --accent-foreground: #f1f5f9;
  --border: #1e293b;
  --input: #334155;
  --primary: #f97316;
  --primary-hover: #fb923c;
  --primary-foreground: #0f172a;
  --primary-soft: #431407;
  --link: #fb923c;
  --link-hover: #fdba74;
  --sidebar: #020617;
  --sidebar-accent: #0f172a;
  --sidebar-active: #0f172a;
  --sidebar-border: #0f172a;
  --success-text: #34d399;
  --success-bg: #022c22;
  --success-border: #065f46;
  --success: #10b981;
  --warning-text: #fbbf24;
  --warning-bg: #451a03;
  --warning-border: #92400e;
  --danger-text: #f87171;
  --danger-bg: #450a0a;
  --danger-border: #991b1b;
  --danger: #ef4444;
  --info-text: #38bdf8;
  --info-bg: #082f49;
  --info-border: #075985;
  --info: #0ea5e9;
  --leave-text: #818cf8;
  --leave-bg: #1e1b4b;
  --leave-border: #3730a3;
  --leave: #6366f1;
  --chart-grid: #1e293b;
  --chart-axis: #94a3b8;
}

@theme inline {
  --color-sunrise-50: #FFF7ED;
  --color-sunrise-100: #FFEDD5;
  --color-sunrise-200: #FED7AA;
  --color-sunrise-300: #FDBA74;
  --color-sunrise-400: #FB923C;
  --color-sunrise-500: #F97316;
  --color-sunrise-600: #EA580C;
  --color-sunrise-700: #C2410C;
  --color-sunrise-800: #9A3412;
  --color-sunrise-900: #7C2D12;
  --color-sunrise-950: #431407;
  --color-slate-50: #F8FAFC;
  --color-slate-100: #F1F5F9;
  --color-slate-200: #E2E8F0;
  --color-slate-300: #CBD5E1;
  --color-slate-400: #94A3B8;
  --color-slate-500: #64748B;
  --color-slate-600: #475569;
  --color-slate-700: #334155;
  --color-slate-800: #1E293B;
  --color-slate-900: #0F172A;
  --color-slate-950: #020617;
  --color-background: var(--background);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-heading: var(--heading);
  --color-foreground: var(--foreground);
  --color-muted-foreground: var(--muted-foreground);
  --color-placeholder: var(--placeholder);
  --color-muted: var(--muted);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-brand: var(--brand);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary-soft: var(--primary-soft);
  --color-link: var(--link);
  --color-link-hover: var(--link-hover);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-icon: var(--sidebar-icon);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-active: var(--sidebar-active);
  --color-sidebar-active-foreground: var(--sidebar-active-foreground);
  --color-sidebar-active-icon: var(--sidebar-active-icon);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-label: var(--sidebar-label);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-success-text: var(--success-text);
  --color-success-bg: var(--success-bg);
  --color-success-border: var(--success-border);
  --color-success: var(--success);
  --color-warning-text: var(--warning-text);
  --color-warning-bg: var(--warning-bg);
  --color-warning-border: var(--warning-border);
  --color-warning: var(--warning);
  --color-danger-text: var(--danger-text);
  --color-danger-bg: var(--danger-bg);
  --color-danger-border: var(--danger-border);
  --color-danger: var(--danger);
  --color-info-text: var(--info-text);
  --color-info-bg: var(--info-bg);
  --color-info-border: var(--info-border);
  --color-info: var(--info);
  --color-leave-text: var(--leave-text);
  --color-leave-bg: var(--leave-bg);
  --color-leave-border: var(--leave-border);
  --color-leave: var(--leave);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-chart-6: var(--chart-6);
  --color-chart-grid: var(--chart-grid);
  --color-chart-axis: var(--chart-axis);
  --font-display: var(--font-plus-jakarta-sans), "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
  --font-sans: var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif;
  --radius-lg: 8px;
  --radius-xl: 12px;
  --shadow-card: 0 1px 2px rgba(15,23,42,0.06);
  --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1);
  --shadow-xl: 0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1);
}

@layer base {
  * { @apply border-border outline-ring/50; }
  body { @apply bg-background text-foreground font-sans antialiased; }
  h1, h2, h3, h4 { @apply font-display text-heading tracking-[-0.01em]; }
  :focus-visible { @apply outline-none ring-2 ring-ring ring-offset-2 ring-offset-background; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

- Add `shadow-card` cards as `rounded-xl border bg-card shadow-card`.
- shadcn/ui components read these same variable names (`--primary`, `--muted`, `--sidebar-*`, `--chart-*`…). After adding a component, swap its default `focus-visible:ring-[3px] ring-ring/50` for the ring above and its radius classes for `rounded-lg` / `rounded-xl` where they differ.
- Recharts: pass colors as `var(--chart-1)` … `var(--chart-6)`; `<CartesianGrid strokeDasharray="4 4" stroke="var(--chart-grid)" vertical={false} />`; ticks `{ fontSize: 12, fill: "var(--chart-axis)" }`.
- Design canvases, decks and prototypes outside the app load `project/tokens.css` (the same names, themed by `data-theme="light|dark"`) and the two variable fonts in `project/fonts/`.
