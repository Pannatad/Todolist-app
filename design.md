# Design — Personal Agent

A locked design system for this app. New and redesigned screens read this file first and share one visual language.

## Genre

Modern-minimal, with an austere iOS-like application voice. The interface is a calm secretary: it tells the user what matters now and keeps actions close to the work.

## Macrostructure family

- App pages: **Workbench** — compact identity header, one active workspace, persistent task navigation.
- Content pages: **Long Document** — reserved for reports and long AI output.
- Marketing pages: not currently in scope.

## Theme

- Paper: `oklch(97.5% 0.003 265)` light / `oklch(14% 0.012 285)` dark.
- Ink: `oklch(17% 0.012 285)` light / `oklch(95% 0.008 285)` dark.
- Accent: ink, set by `src/planner-theme.css` over the base indigo token. Use only for the active destination, primary actions, and focus.
- Semantic red, green, and amber communicate error, completion, and due-soon state; they are never the main palette.

## Typography

- One native sans system for the wordmark, headings, body, controls, and data.
- Weights: 400 body, 500 controls, 600 labels, 700 headings. Never 800 or 900.
- Type scale: 13 / 15 / 17 / 20 / 22 / 28 / 32. Product UI uses fixed sizes, not fluid display type.

## Spacing and shape

- Four-point named scale from `--space-3xs` through `--space-4xl`.
- Cards: 16px radius, one hairline border, whisper shadow maximum.
- Controls: 12px radius, 44px minimum touch target.
- Navigation: on wide screens, one floating sidebar in the dial's band material that keeps the same colors on every page, with the current page on a raised piece that glides between items; safe-area-aware bottom bar on mobile. Items may show one quiet status (next event, tasks due, habits done).

## Motion

- State changes use `--ease-out`, `--ease-in`, and `--ease-in-out` only.
- Motion is limited to button press, tab crossfade, sheet presentation, and functional loading.
- Reduced motion collapses spatial movement to a 150ms opacity change.

## Microinteractions stance

- Silent success when the result is visible.
- Errors and hidden async outcomes use non-blocking toasts.
- Focus appears instantly; hover never owns unique functionality.
- Reversible destructive actions should use optimistic update plus Undo.

## CTA voice

- Primary: ink fill (paper-coloured in dark mode), one-line verb label.
- Secondary: card-coloured surface with a visible hairline border.
- Icon-only actions always have an accessible name and tooltip/title.

## Per-page allowances

- App pages do not use decorative enrichment, gradient blobs, dot-grid paper, rotated stickers, or fake device chrome.
- Category colours appear only as small dots, and as the fill of a dial ring, band or progress run.
- Today centers on one 24-hour dial (noon at the top) that shows the schedule by energy. The schedule beside it is Plan's day column, the same parts (`src/components/magic/DayColumn.jsx`), with a number on the blocks that carry a priority and a ring on those tied to a task. It scrolls on its own, opens near now or the next event, and follows the clock until you scroll it. Each priority is a small copy of the dial showing its rank and hour, and each open task shows its due date as a calendar leaf. These share one face, one band, and one light that falls away from the current time. Everything else is type and space, with no cards.
- The other pages reuse those pieces (`src/ui/sundial.css`, `ProgressDial`, `WeekBand`, `DateLeaf`): University counts down to exams on dials and rests its agenda dates on one band; Habits puts the week on a band and each habit on a dial; Learning shows paths as dials; Projects lays each project's stages end to end on one band, and its calendar gives every week a band; Tasks rests each day of the week view on a calendar leaf; Plan hangs seven day ribbons (brightest at noon) from the week band, which also shows each day's energy.
- Schedule blocks: hue is energy, depth of color is priority. They never move or resize by dragging.
- Choosing when (`src/components/when/`): the day is a week band that unfolds into its month, with each day's energy under its number; the start and length are one block on a small dial, dragged to move and pulled by its dot to resize, with typed times, 5-minute steps and length chips beside it. Never the browser's own date or time boxes in the event sheet, Craft a day, or for a task's due date. On touch only the block and its dot hold the finger, so the sheet still scrolls.
- When a task is due (`DueRow`, `DuePicker`): one row, "Thu, Dec 24, 5 PM", that unfolds in place. The same dial shows a single hand instead of a block, with 9 AM, Noon, 5 PM and 11:59 PM beside it. Quick add leaves the dial out. A day on its own means 9 AM, or 11:59 PM when that is today and 9 AM has passed (`src/utils/dueTime.js`).
- Ticking something off (`CheckRing`, `.check-list`): a thin 24px ring in a 44px target, lined up with the heading above, with hairlines between rows. It hints at its tick on hover, fills with the category colour and draws the tick when pressed. Its rim fills as steps get done. On Tasks a second press within the first moment takes it back. No bands or raised knobs behind checks.
- Page icons (`src/shell/navIcons.jsx`) are our own: solid shapes in two depths of one ink, and one part that turns sun amber on the page you are on. Never a stock line icon in the sidebar or tab bar.
- Header buttons (`BarButton`) are pieces raised off the page like the dial's face, and the main one is ink. Pass `text` to spell the main action out on desktop. Their glyphs (`src/ui/glyphs.jsx`) move a little on hover: the plus turns, undo swings back, the dots spread.
- Weeks start on Monday.
- Habits may show streaks. No currency or points surfaces.

## What pages must share

- Personal Agent wordmark, ink accent, type stacks, card/control shapes, focus treatment, and light/dark modes.
- The seven destinations: Today, Plan, Tasks, University, Habits, Learning, Projects.
- One conversational AI surface.

## What pages may differ on

- Information density and list/grid choice required by the task.
- Small semantic colour markers.
- Page-local view controls rendered with the shared segmented control.

## Exports

### tokens.css

The canonical implementation is [`tokens.css`](tokens.css). It contains the complete light/dark palette, type, space, radius, motion, shadow, and z-index tokens.

### Tailwind v4 `@theme`

```css
@theme {
  --color-paper: oklch(97.5% 0.003 265);
  --color-paper-2: oklch(95% 0.004 265);
  --color-card: oklch(99.5% 0.001 265);
  --color-rule: oklch(88% 0.005 265);
  --color-muted: oklch(49% 0.012 265);
  --color-ink: oklch(17% 0.008 265);
  --color-accent: oklch(52% 0.18 285);
  --font-display: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", ui-sans-serif, system-ui, sans-serif;
  --font-body: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", ui-sans-serif, system-ui, sans-serif;
  --spacing-xs: 0.5rem;
  --spacing-sm: 0.75rem;
  --spacing-md: 1rem;
  --spacing-lg: 1.5rem;
  --spacing-xl: 2rem;
  --radius-card: 1rem;
  --radius-input: 0.75rem;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
}
```

### DTCG `tokens.json`

```json
{
  "$schema": "https://design-tokens.github.io/community-group/format/",
  "color": {
    "paper": { "$value": "oklch(97.5% 0.003 265)", "$type": "color" },
    "card": { "$value": "oklch(99.5% 0.001 265)", "$type": "color" },
    "ink": { "$value": "oklch(17% 0.008 265)", "$type": "color" },
    "accent": { "$value": "oklch(52% 0.18 285)", "$type": "color" },
    "focus": { "$value": "oklch(60% 0.2 280)", "$type": "color" }
  },
  "font": {
    "display": { "$value": "-apple-system, BlinkMacSystemFont, SF Pro Display, SF Pro Text, ui-sans-serif, system-ui, sans-serif", "$type": "fontFamily" },
    "body": { "$value": "-apple-system, BlinkMacSystemFont, SF Pro Text, SF Pro Display, ui-sans-serif, system-ui, sans-serif", "$type": "fontFamily" }
  },
  "space": {
    "sm": { "$value": "0.75rem", "$type": "dimension" },
    "md": { "$value": "1rem", "$type": "dimension" },
    "lg": { "$value": "1.5rem", "$type": "dimension" }
  }
}
```

### shadcn/ui CSS variables

```css
:root {
  --background: 97.5% 0.008 285;
  --foreground: 17% 0.012 285;
  --card: 99.3% 0.004 285;
  --card-foreground: 17% 0.012 285;
  --primary: 52% 0.18 285;
  --primary-foreground: 98% 0.008 285;
  --muted: 94.5% 0.01 285;
  --muted-foreground: 49% 0.018 285;
  --border: 88% 0.012 285;
  --input: 88% 0.012 285;
  --ring: 60% 0.2 280;
  --radius: 1rem;
}
```
