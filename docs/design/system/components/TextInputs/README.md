# TextInputs

Text, password, search and textarea inputs, and the anatomy every form field follows.

Input: `h-10 rounded-lg border border-input bg-card px-3 text-sm text-heading placeholder:text-placeholder hover:border-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:bg-muted disabled:opacity-50 aria-invalid:border-danger`.

A field is `label` (14 px medium, `*` in `text-danger-text` when required) → control → helper (`text-xs text-muted-foreground`) or, on error, an error line with `CircleAlert` in `text-danger-text`, linked with `aria-describedby`. Password has an eye toggle with `aria-pressed`; search has a `⌘K` kbd that becomes a spinner while loading and a clear button once filled.
