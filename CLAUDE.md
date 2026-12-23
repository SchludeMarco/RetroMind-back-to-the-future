# Working conventions for this repo

Back to the Future (since 2026-12-16) is the future-only successor of
RetroMind Horizon (repo SchludeMarco/retromind---timetravel, retired). Its own
app and Vercel project (https://retromind-back-to-the-future.vercel.app),
opened from RetroMind (repo SchludeMarco/retromind) as a layer with a
time-jump animation, and open only to the guests of RetroMind's guest list
(middleware.js, app id `back-to-the-future`).

Only the future, with one door into it: since 2026-12-17 the area "Now"
(`src/NowScreen.tsx`, `api/now.js`) shows current events, but always as the
launch pad – every story ends in a look ahead you can jump to. Beyond that, no
"just happened" and no past predictions. Own neon look; no film logos, cars,
characters or other imagery from the movie. One deliberate exception, asked
for by Marco on 2026-12-19: "Then & Now" (`src/ThenNowScreen.tsx`) compares how
it was with how it is, and each card ends in a look ahead with a jump.
Pictures in "Now" are only free
Wikipedia/Commons images (pilicense=free) or the own scenes in `src/NowArt.tsx`.
No live video here: live news belongs to the present, so since 2026-12-22 it
plays in RetroMind's wall calendar "Gegenwart" (`components/LiveNews.tsx`
there).

## Pull requests: always merge

When Claude Code opens a pull request against this repo and it is green (CI
passing, no merge conflicts, no unresolved review comments blocking it),
merge it. If something still needs a human call, ask before merging.

## Changelog and README: keep them current

Every change that reaches the app gets an entry in `CHANGELOG.md` under
"Unreleased" (newest on top, plain German, what changes for users, with date
and PR number). In the same PR, update `README.md`: features under "Was Back
to the Future kann", ideas under "Ideen und offene Punkte" (Muss / Sollte /
Könnte); ideas that got built are removed from that list.

## Languages

The UI is American English by default, German selectable (`src/i18n.ts`,
RetroMind hands its language over as `?lang=`). All user-visible text goes
through `tr('English', 'Deutsch')`, and the AI prompt in `api/future.js`
exists in both languages.

## Removed content

UI parts or assets that are removed from the app are moved into
`_removed_content/` (with a line in its README) instead of being deleted.
