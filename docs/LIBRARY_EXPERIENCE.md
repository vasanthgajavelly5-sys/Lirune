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
- Greetings refresh when the local period, local date, reading context, or a meaningful return changes; a routine window focus does not rotate the message.

No location permission, server clock, IP lookup, GPS data, analytics, or cloud storage is used.

## Welcome-back behaviour

The main Library greeting is always visible in the Library header or hero. Contextual toasts are limited to a 30-minute-or-longer absence and dismiss manually. Navigation does not create a new toast.

Desktop refreshes on Library initialization, library-context changes, window focus, and document visibility. Mobile refreshes on app foreground transitions and library-context changes. Neither platform uses a periodic background timer; local-time and timezone changes are picked up when the app becomes active again.

## Library information architecture

The redesigned Library prioritizes:

1. Time-aware greeting and supporting reading context.
2. Continue Reading for an unfinished real book.
3. Search and status, collection, sort, and grouping controls.
4. The existing virtualized book grid/list presentation.
5. Existing contextual actions, selection, import, and empty states. Continue Reading uses the real unfinished book, its stored cover when available, author metadata, and current progress.

Missing covers and metadata use the existing fallbacks. No example, fake, or synthetic book is added to the collection.

## Responsive behaviour

Shared measured-width breakpoints adapt compact phones, large phones, tablets, iPad split windows, and large desktop windows. Compact-phone headers place controls above the greeting so the message can wrap without colliding with actions. Reading content and book cards retain bounded dimensions rather than stretching across an entire wide monitor.

## Design tokens and accessibility

The implementation reuses existing theme, surface, border, accent, text, elevation, spacing, radius, and typography tokens for common Library and feedback components. Greeting and section labels retain readable text contrast when users choose a pale accent. Library header, filter, sort, and grouping controls use a 44 dp minimum touch height. It does not add decorative-only dashboard widgets or force reader-theme settings onto Library surfaces.

Primary reusable mobile buttons and empty-state actions use at least 44 dp touch height; desktop icon controls expand on coarse-pointer devices. Reader-specific palettes remain independent from application-shell tokens. Visual acceptance on physical and tablet devices remains a manual verification phase.
