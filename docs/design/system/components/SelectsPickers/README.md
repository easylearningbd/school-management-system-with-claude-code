# SelectsPickers

Select, searchable combobox, multi-select chips and date, month and time pickers.

Triggers copy the input (40 px, `border-input`, same focus ring and `aria-invalid` state). Content is the popover surface `rounded-xl border bg-popover p-1 shadow-lg`; items are `h-9 rounded-lg px-2`, highlighted `bg-accent`, selected with a `text-link` check, disabled at 50%. Combobox = Popover + Command with matches in bold, plus empty and loading rows. Multi-select shows up to three chips then `+N`. Calendar: 36 px days, today `bg-accent` with a `ring-brand` inset ring, selected `bg-primary`, holidays disabled.
