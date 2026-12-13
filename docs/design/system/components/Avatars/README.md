# Avatars

Round avatars at 32, 36 and 96 px, with initials fallback, groups and two-line cells.

Avatar `relative flex size-8 overflow-hidden rounded-full`; `AvatarImage` `object-cover`; `AvatarFallback` initials on a tone chosen by `hash(id) % 5` from `primary-soft/link`, `muted/heading`, `info-bg/info-text`, `success-bg/success-text`, `leave-bg/leave-text`. Groups overlap 8 px with `ring-2 ring-card` and end in `+N`. Two-line cell: avatar + name (`text-sm font-semibold text-heading`) + sub-label (`text-xs text-muted-foreground`), truncating.
