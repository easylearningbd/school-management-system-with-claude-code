# Buttons

Six button variants in three sizes, with icon-only, icon and loading forms.

`npx shadcn@latest add button`, then set `buttonVariants` to:

- base: `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[color,background-color,box-shadow,transform,filter] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none`
- `primary`: `bg-primary text-primary-foreground hover:bg-primary-hover`
- `secondary`: `bg-secondary text-secondary-foreground hover:bg-input`
- `outline`: `border border-input bg-card text-heading hover:bg-accent`
- `ghost`: `text-heading hover:bg-accent`
- `destructive`: `bg-destructive text-destructive-foreground hover:brightness-90`
- `link`: `text-link underline-offset-4 hover:text-link-hover hover:underline`
- sizes: `sm h-8 gap-1.5 px-3` · `md h-9 px-4` (default) · `lg h-10 px-5` · `icon-sm size-8` · `icon size-9` · `icon-lg size-10`

One primary per view. Loading: swap the leading icon for a spinning `LoaderCircle`, set `aria-busy`, change the label to the ongoing verb ("Saving…"). Icon-only buttons need `aria-label` and a tooltip.
