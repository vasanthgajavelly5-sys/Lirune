# Library Experience

## Approved greeting copy

All greeting text and selection rules are defined in the shared
[`js/greeting.js`](../js/greeting.js) engine used by Windows and mobile.
Platform components render only its selected heading.

| Local period | Time | Approved greetings |
|---|---|---|
| Morning | 05:00-11:59 | `Good morning, reader!`; `Morning! Ready for a fresh chapter?`; `Fresh day, fresh pages!`; `Let's start the day with a story!` |
| Afternoon | 12:00-16:59 | `Good afternoon!`; `Hey, reader! What's next?`; `Time for a few good pages!`; `Your next chapter awaits!` |
| Evening | 17:00-20:59 | `Good evening, reader!`; `Evening! Let's get reading!`; `Ready for a little story time?`; `Another chapter? Let's go!` |
| Late night | 21:00-04:59 | `Hello, night owl!`; `Still up? Let's read!`; `One more chapter?`; `Late-night pages, let's go!` |

Situation-specific approved greetings are `Welcome to Lirune!` for a first-ever
launch, `Finished a story? What's next?` when a book was completed since the
previous visit, `Back for another chapter?` when an available unfinished book
has saved progress, `Hey, welcome back!` after an absence of at least four
hours, `Ready for your first chapter?` for an empty Library, and
`Back again, night owl!` for a four-hour return during late night.

## Selection and session rules

Context is evaluated in this order: first-ever launch; recently completed
book; available unfinished book with progress greater than zero and less than
100 percent; return after four hours; empty Library; normal local-time greeting.
For a four-hour late-night return, the late-night return wording is used unless
a higher-priority completion or unfinished-book condition applies. Book
completion and resumability use persisted progress, availability, and last-read
timestamps rather than inferring reading history from the Library contents.
ZIP containers shown only in Folders do not count as Library books for
empty-library or reading-context decisions.

The shared engine uses the operating-system local clock. A cold launch starts a
new session; returning from the foreground after four hours starts a new
greeting session. A shorter foreground return, navigation, search, settings,
re-render, or orientation change reuses the active session greeting.

The local preference state stores the active greeting ID, last displayed ID,
session ID, a separate rotation position per period, greetings already used
that local day, visit timestamps, and local date/timezone information. Selection
is deterministic: it advances the period's persisted position, prefers a
greeting not yet used that day, and avoids the last greeting when alternatives
exist. Local date and timezone changes are handled at lifecycle events without
periodic timers or changing an active-session greeting.

Windows stores this preference locally; Android and iOS use the existing local
book-preference repository. There are no network requests, analytics, cloud
synchronization, location permissions, GPS, IP geolocation, or server-time
dependencies.

## Library arrangement

The Library presents one minimal greeting heading, Search, the All/Reading/
Favorites categories, existing sorting and filtering controls, the Continue
Reading card, and the actual book collection. It does not show greeting
subtitles, period labels, counts, statistics, footers, cards, or welcome-back
toasts.

Continue Reading uses an available book with saved progress between zero and
100 percent. Missing or completed books are not presented as resumable.

## Responsive behaviour

Shared measured-width breakpoints adapt compact phones, large phones, tablets,
iPad split windows, and large desktop windows. Compact-phone headers place
controls above the greeting so the message can wrap without colliding with
actions. Reading content and book cards retain bounded dimensions rather than
stretching across an entire wide monitor.

## Design tokens and accessibility

The implementation reuses existing theme, surface, border, accent, text,
elevation, spacing, radius, and typography tokens for common Library and
feedback components. Greeting and section labels retain readable text contrast
when users choose a pale accent. Library header, filter, sort, and grouping
controls use a 44 dp minimum touch height. It does not add decorative-only
dashboard widgets or force reader-theme settings onto Library surfaces.

Physical-device and tablet visual acceptance remains a manual verification
phase where those devices are unavailable.
