# MenusPopovers

Dropdown menu, popover and tooltip.

Menus and popovers use the popover surface (`rounded-xl border bg-popover p-1 shadow-lg`). Items `h-9 rounded-lg px-2`: icon, label, right-aligned shortcut; highlighted `bg-accent`; disabled 50%; checkbox items show a check; submenus open to the right; destructive items `text-danger-text` last, after a separator. Popovers may hold small forms or details and point at their trigger. Tooltips invert (`bg-heading text-card`, 8 px radius, 12 px text), never contain actions, and open on hover and focus after 150 ms.
