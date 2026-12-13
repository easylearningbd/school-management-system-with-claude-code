# Feedback

Toasts, inline alert banners, empty states with their illustration style, and skeleton loaders.

Toasts (Sonner): popover surface, colored icon (success/error/info), title + one line, optional action, close; bottom-right, 4 s, errors stay until dismissed. Alerts: `rounded-xl border-{tone}-border bg-{tone}-bg`, title in `{tone}-text`, description in `foreground`, optional link and dismiss. Empty states: one illustration (1.75-stroke slate line art on a horizon with a Sunrise sun rising behind), a short title, one line of help, at most two actions. Skeletons: `animate-pulse rounded-lg bg-input`, shaped like the content they replace, `motion-reduce:animate-none`.
