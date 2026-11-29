# Calm UI pass — design

## Why
LifeOS should feel easy, peaceful and uncluttered. Each screen should show only what is needed right now. A monospace typeface gives it a quiet, considered character.

## Goals
- Less on screen on every page: fewer boxes, fewer numbers, fewer always-open forms.
- One calm visual language across the whole app, in both light and dark themes.
- Monospace type throughout.
- Common actions stay one tap away.

## Non-goals
- No changes to data, server actions, validation or the database.
- No new features.
- No page-by-page layout rewrites (approach C).

## Anti-goals (this fails even if it works)
- Things become hard to find because they are hidden too deeply.
- Long text (notes, reviews) becomes tiring to read in mono.
- Any existing flow breaks, including form errors, notices and pending buttons.
- The six-item mobile bar changes. It stays exactly as it is.

## Approaches considered
- **A. Restyle only.** Font, colours and spacing change. Low risk, but the clutter stays.
- **B. Restyle plus declutter.** *Chosen.* Real reduction in what is on screen, and the logic is untouched.
- **C. Redesign page by page.** Possibly the calmest result, but too large and it risks tested flows.

## Design (approach B)

### Type
- Geist Mono, loaded with `next/font/google`, used everywhere.
- Base size about 14px, line height 1.6.
- Headings use normal or medium weight, never bold blocks.
- No all-caps "kicker" lines (see Case below).

### Colour (matches the approved mockup)
- Neutral and almost monochrome:
  - white page and panel surfaces, with a faint grey for the active nav item
  - near-black text
  - mid-grey secondary text, and a lighter grey for labels and metadata
- Hairline grey borders, dashed for the folded "+ add" line. No shadows, small radius (about 6px).
- No brand accent colour. The current green primary becomes near-black (buttons are black fill with white text, or outline).
- Colour is used only for meaning: red for overdue and errors, plus muted success and warning tones where status needs it.
- Dark theme mirrors this: near-black surfaces, off-white text, grey hierarchy.
- Changes live in the CSS variables in `app/globals.css`, so every page follows.

### Case
Lowercase for navigation, labels, headings and buttons, as in the mockup. User content keeps its own case.

### Space
- More whitespace and fewer containers. Panels become plain sections separated by space or a hairline rather than cards.
- Content width capped at about 880px.

### Sidebar
- Brand reduced to a plain `lifeos` wordmark.
- The workspace switcher, which duplicates the profile card, is removed.
- Groups:
  - **Today**: Overview, Tasks, Habits, Planner, Calendar. Always open.
  - **Pillars**: the 5 pillar pages. Collapsible.
  - **More**: the 7 growth and reflection pages. Collapsible.
- Collapsible groups use `<details>` and open automatically when the current page is inside them.
- Footer: a single line with Settings, Sign out and the user's name.
- The topbar loses the "Workspace /" breadcrumb and keeps only the page name and the theme toggle.

### Forms
- A shared `AddPanel` (`<details>`/`<summary>`, for example "+ Add task") wraps every create form. It is closed by default.
- `AddPanel` opens by default when the page shows a validation-error notice for that form, so errors are never hidden.
- Edit forms on detail pages get the same treatment ("Edit").
- It works with the keyboard natively.

### Summary tiles and headers
- Page headers shrink to the title plus at most one quiet line.
- Tile rows shrink to at most 2–3 key numbers per page, shown as one inline stat line (`3 open · 12 done`) rather than boxed tiles.
- Home keeps its weekly summary but in the same quiet inline form.

### Motion
Motion follows `.agents/skills/emil-design-eng`:
- Transitions under 200ms, ease-out, and only on specific properties.
- Press feedback on buttons.
- `<details>` opening is not animated.
- `prefers-reduced-motion` is respected.

### Layout safety
The `.agents/skills/break-ui` rules apply:
- `min-width: 0` and `overflow-wrap: anywhere`, because mono text is wider.
- Check at 375px and 1280px.

## Verification
- Type check, build and all unit tests.
- Browser check of every page at 375px and 1280px, in light and dark, as the staging QA users:
  - no horizontal overflow
  - forms open, submit and show errors
  - mobile bar unchanged

## Left to the builder
- Which 2–3 numbers each page keeps.
- Exact colour values within the direction above.
- Where an inline "+ Add" sits on each page.
