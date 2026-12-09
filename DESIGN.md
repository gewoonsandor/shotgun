# Design

World: "glovebox": warm paper, ink text, one deep-teal accent. Hairline rows instead of cards.

## Tokens (apps/web/src/app.css)

- Colour (OKLCH): `--paper`, `--raised`, `--ink`, `--ink-2`, `--line`, `--accent`, `--accent-ink`, `--danger`, `--ok`. Dark values swap under `prefers-color-scheme`.
- Person colours come from the API (`users.color`), applied as `--c` on `.dot`.
- Type: Instrument Sans (self-hosted, variable 400-700), tabular numerals globally. `h1` 1.75rem, `.lede` 1.5rem, body 1rem.
- Space: `--s1..--s6` = 4, 8, 12, 16, 24, 40px. Radius 14px. Touch targets >= 48px.
- Motion: one entrance (`rise`) per screen, sheet slide-up, exponential ease-out, reduced-motion respected.

## Components

- `.lede` sentence, `.list` hairline rows, `.btn` (`.primary`, `.ghost`, `.danger`, `.icon`), `.seg` segmented control, `.field` form control.
- `Sheet.svelte`: native `<dialog>` as bottom sheet for every create/edit/confirm.
- Icons: authored in `lib/Icon.svelte`, 24px grid, 1.75 stroke, round caps. No emoji.
- Bottom nav: Home, Calendar, Map, Costs. Settings sits behind the gear on Home.
