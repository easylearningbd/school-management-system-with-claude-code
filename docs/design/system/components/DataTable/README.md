# DataTable

The list table used for students, staff, fees and attendance.

TanStack Table + shadcn `Table`. Toolbar: filter selects, search, then Import, Export and the primary action last. Header `h-11 bg-muted text-xs font-medium text-heading`; rows `h-13 border-b`, hover `bg-muted/60`, selected `bg-primary-soft`. Sortable headers are ghost buttons with `ArrowUp`/`ArrowDown`/`ChevronsUpDown` and `aria-sort`. Row actions: outline `size-8` icon buttons plus a ghost `…` menu with destructive items last. Selecting rows replaces the toolbar with a `bg-primary-soft` bulk bar. Pagination: rows-per-page select, range text, numbered pages with the current one filled. Empty uses the empty-state illustration; loading shows skeleton rows.
