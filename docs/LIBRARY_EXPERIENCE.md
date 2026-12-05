# Library Experience

## Intelligent greetings

Greeting periods are derived from the operating-system local clock:

| Period | Local time |
|---|---:|
| Morning | 05:00-11:59 |
| Afternoon | 12:00-16:59 |
| Evening | 17:00-20:59 |
| Late night | 21:00-04:59 |

The desktop and mobile implementations use the same priority rules:

- Empty libraries receive an empty-state invitation.
- A user with unfinished reading progress receives a continue-reading-oriented greeting.
- Returning sessions use welcome-back wording after a 30-minute absence.
- Period messages rotate deterministically from a local recent-message state.
- The same greeting remains stable during React/render lifecycles and navigation.

No location permission, server clock, IP lookup, GPS data, analytics, or cloud storage is used.

## Welcome-back behaviour

The main Library greeting is always visible in the Library header or hero. Contextual toasts are limited to a meaningful resumed session and dismiss manually. Navigation does not create a new toast.

Desktop refreshes on Library initialization, window focus, document visibility, and an hourly period check. Mobile refreshes on foreground transitions and a one-hour period check.

## Library information architecture

The redesigned Library prioritizes:

1. Time-aware greeting and supporting reading context.
2. Continue Reading for an unfinished real book.
3. Search and status, collection, sort, and grouping controls.
4. The existing virtualized book grid/list presentation.
5. Existing contextual actions, selection, import, and empty states.

Missing covers and metadata use the existing fallbacks. No example, fake, or synthetic book is added to the collection.

## Responsive behaviour

Shared measured-width breakpoints adapt compact phones, large phones, tablets, iPad split windows, and large desktop windows. Reading content and book cards retain bounded dimensions rather than stretching across an entire wide monitor.

## Design tokens and accessibility

The implementation reuses existing theme, surface, border, accent, text, and elevation tokens. It does not add decorative-only dashboard widgets or force reader-theme settings onto Library surfaces.

Buttons, cards, search fields, and toast controls preserve touch targets, keyboard/focus affordances, theme contrast, and reduced-motion-safe transitions. Visual acceptance on physical and tablet devices remains a manual verification phase.
