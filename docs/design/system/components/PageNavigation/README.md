# PageNavigation

Breadcrumb, underline and segmented tabs, page headers and the multi-step form stepper.

Breadcrumb: muted links, `ChevronRight` separators, current page in `text-heading`, middle items collapse into `…`. Underline tabs for sections of a record (active bar `bg-brand`, counts in a muted pill); segmented tabs (`bg-muted p-1`, active `bg-card shadow-card`) for views of the same data — inactive text is `text-foreground`, since muted text fails on `muted`. Page header: title (`page-title`), breadcrumb beneath, actions right with the primary last. Stepper: done `bg-primary` + check, current `border-primary bg-primary-soft`, upcoming `border-input`, error `border-danger bg-danger-bg` with the count of problems.
