# Lafeef design system — "semester table"

Lafeef (لفيف) means a gathering. University club life gathers around a
shared timetable: the week, the event hour, the assessment deadline, the
record of who came. The interface is composed like that table — calm,
formal and ordered by time and evidence, not decorated with motifs.

The system replaced the earlier "campus ledger" direction. Nothing in it
is copied from a template or kit; external references were studied for
principles only (idea from the subject, plain language, answers paired
with evidence, controls beside results, no decorative ornament).

## Principles

- **Start inside the task.** Dashboards open with the person's next
  obligation or decision, not a hero banner.
- **Answers carry evidence.** A figure sits beside its label, unit,
  comparison week and response count. Suppressed analytics stay
  suppressed and say why.
- **Space and hairlines separate; boxes are earned.** Sections sit on
  the page under a serif heading. A bordered surface is reserved for
  forms, passes and grouped records. Repeated identical cards are not
  the default container.
- **Words first.** Navigation is a plain index. Status is a word with a
  dot, never colour alone. Icons are small, single-colour and always
  paired with text or an accessible name.
- **No ornament.** No gradients, glow, glass, arch shapes, numbered
  eyebrows, tracked uppercase labels, icon chips or resting shadows.
  Floating layers (menus, dialogs, toasts) are the only shadow.
- **Motion touches the affected object only** and collapses under
  `prefers-reduced-motion`.

## Typography

Two voices, both open-licensed (OFL) and loaded with `next/font/google`:

| Role | Face | Notes |
|---|---|---|
| Display (titles, large figures) | **Markazi Text** 500/600/700 | An Arabic+Latin serif pair drawn as partners; formal without calligraphy. Sets small, so display sizes run large. Headings and figures ≥20px only. |
| Interface (body, tables, forms) | **IBM Plex Sans Arabic** 400/500/600/700 | Its Latin is Plex Sans, so Arabic, English and numerals share one voice. Tabular Latin digits suit tables. |

Rules: Arabic line-height is taller (body 1.85, headings 1.45);
letter-spacing is always zero for Arabic (tracking breaks letter
joins); emphasis is weight, never fake italics. Card and row titles
stay in the interface face at 600; the serif is for page/section
titles, club and event names, and headline figures.

## Colour — slate, chalk, brick

Flat colour from campus materials: blackboard slate, limestone chalk,
brick. Roughly 80% neutrals, 15% slate, 5% brick. Brick is an accent
(active markers, focus, the rule under a figure), never the primary
button — slate is — which keeps it distinct from danger red.

Tokens are RGB CSS variables in `src/app/globals.css`, exposed in
`tailwind.config.ts`. Token names are stable API from earlier phases:
`pine` is the slate action scale, `brass` the brick accent scale,
`clay` danger, `mint` success, `sky`/`blush`/`peach` muted category
accents. Key values: canvas `#f5f5f1`, surface `#ffffff`, line
`#d6d9d4`, ink `#1f2328`, muted `#525a63`, slate-800 `#263342`,
brick-700 `#8a3527`. Text pairs are AA-checked in
`tests/designSystem.test.ts`; the focus ring is brick on canvas.

Dark values exist for readiness (`[data-theme="dark"]`); no toggle is
shipped, as before.

## Form

- Radius: controls 4px, cards 6px, panels 8px. Nothing pill-shaped
  except dots and progress tracks' ends are square.
- Elevation: none at rest. One shadow for floating layers.
- Spacing: page sections breathe (`space-y-10`, `mt-section` 3rem);
  figures and directory entries use wide gutters instead of boxes.
- Tables: quiet header with an ink rule, ruled rows, caption for
  assistive tech, focusable scroll region on small screens.
- Charts: slate/brick/moss/amber series, hairline grid, plain-language
  summary above, screen-reader data table always.
- Forms: labels above controls, hints and errors in words, native
  radios/checkboxes, 44px minimum touch height.

## Composition by role

- **Public:** one statement, live figures as a table of numbers, roles
  as prose columns, clubs as directory entries, events as a schedule
  with the date first. The offer and next step read in seconds.
- **Auth:** a quiet statement column beside the form on wide screens;
  the form alone, set like a document, on phones. The privacy line is
  part of the layout.
- **Student:** greeting as a heading, obligations first (assignments,
  open assessments), figures as a ruled row, upcoming events as a
  schedule, suggested clubs as directory entries.
- **President / admin:** plain index rail, serif page title with a
  plain description, figures with evidence, sections unboxed, tables
  and lists doing the work. Controls stay beside the results they
  filter; totals reconcile after filtering.

Mobile is recomposed, not shrunk: bottom tab bar with the first
destinations plus the full index in a drawer, figures two across,
schedule rows keep the date column, tables scroll in a labelled
region.

## States and accessibility

Loading skeletons, empty / no-results / below-threshold /
no-permission empty states, inline errors with retry, toasts for
mutation results, and success screens are distinct and worded, never
colour-only. RTL uses logical utilities throughout; user/AI text is
`dir="auto"`, technical values stay LTR, charts stay LTR with an
sr-only table. Focus is a 2px brick outline everywhere.

## Copy and code language

English in code, comments and docs; Arabic only in i18n dictionaries
and user-facing copy. Every new key lands in both `en` and `ar`.

## Visual layer and mobile containment

Text never carries a screen alone. The landing opening pairs the
statement with an original drawn scene — members at one table under
the week timetable (`SemesterTableScene`) — and club entries carry
identity marks (or the club's own cover image), events a ruled date
block, and dashboards a decision-first lead: the headline figure,
its participation bar, the week rhythm, and the actions waiting,
before any secondary figures. Visuals encode identity, time, or
evidence; none is filler.

Mobile containment rules, learned from screenshot review: the skip
link is fixed and translated off-canvas until focus (an absolutely
positioned sr-only link expands RTL pages); the topbar keeps only
menu, mark, language, notifications, and account on phones (support
lives in the drawer); filter selects share one row under the search;
and table scroll regions are LTR containers around a locale-direction
table, so wide RTL tables scroll internally instead of expanding
the page. Scores are LRM-isolated so "4.5 / 5" reads correctly in
Arabic text.

## Second visual pass: identity, evidence, orientation

Visual presence grows through a shared index (`VisualIndex`), never
through decoration. Deterministic timetable motifs identify clubs and
categories (the club's own cover/logo always wins when present);
five-part ruled scales show scores out of five; ten-tick evidence bars
show participation/completion; capped count ticks make small counts
scannable beside the numeral. Role pathways on the landing are drawn
as practical routes with one-color icons, auth carries the semester
table scene beside the form, reports open with a document mark, and
empty/privacy/search states use formal table-and-record artwork.
Charts mark the scale maximum with a dashed brick reference line.
Every visual is labelled or decorative-hidden, colour never carries
meaning alone, and mobile layouts recompose rather than shrink.
