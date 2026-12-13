# Dialogs

Dialog, confirm-delete alert dialog and right-side sheet.

Overlay `bg-slate-950/60`. Content `rounded-xl border bg-popover p-6 shadow-xl max-w-md`, title 18 px semibold, one line of description, actions bottom-right (Cancel outline, then the action). Confirm delete uses `AlertDialog`, a `danger-bg` icon tile, names the record, says what is lost, and asks for a deliberate step (type the ID) before the destructive button enables; show the loading state while it runs. Sheet: right side, 380 px, header / scrolling body / footer with Reset and Apply.
