# Shotgun — plan

> _Calling shotgun_ — the age-old sibling claim on the car.
> A private PWA for two brothers sharing one car: who has it, where it is, what it costs.

---

## 1. Scope

| Feature           | What it does                                                                                                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Calendar**      | Reserve the car for a time range. Overlaps are rejected by the database. Month grid plus an agenda list. Each person has their own color.                                                                      |
| **Parking map**   | "I parked here" takes the current GPS position. Drag the pin to correct it, add an optional note (e.g. "P2, spot 41"), then save. Everyone sees the last position, and there is a "Navigate" deep link.        |
| **Monthly costs** | Recurring costs (insurance, tax, parking permit, …) normalised to a monthly amount, plus one-off expenses (tyres, repair). Shows each person's share against what they paid, and the transfer that settles it. |
| **Fuel costs**    | Log the odometer after you drive. km are attributed per person, fuel purchases are logged, and cost/km = fuel spent ÷ km driven. Shows each person's balance and a **Settle** button that closes the period.   |
| **Auth**          | Authentik SSO (OIDC). Only members of one Authentik group can log in.                                                                                                                                          |
| **Install**       | Web app manifest and service worker, so it installs to the home screen on Android and iOS.                                                                                                                     |

**Not building yet** (YAGNI):

- push notifications
- iCal feed
- uneven cost splits
- offline writes
- multiple cars

Each is noted where it would plug in.

---

## 2. Stack (lightweight, one language)

| Layer                             | Choice                                                                              | Why                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime / package manager / tests | **Bun** (workspaces, `bun test`)                                                    | One tool instead of node + npm + jest + tsx.                                                                                           |
| Backend                           | **Hono** on Bun                                                                     | About 14 kB, Web-standard Request/Response, built-in `serveStatic`, cookie helpers, and zod validator middleware.                      |
| DB access                         | **Drizzle ORM** + `postgres` (porsager) driver, `drizzle-kit` migrations            | Typed SQL with no runtime engine. Raw SQL is still available for the exclusion constraint.                                             |
| Auth                              | **`openid-client` v6** (Authorization Code + PKCE) against Authentik                | Standard OIDC with discovery and no vendor SDK. Backend-for-frontend: the browser never sees tokens.                                   |
| Validation / shared types         | **zod** in `packages/shared`                                                        | One schema for both the API validator and the frontend forms.                                                                          |
| Frontend                          | **Svelte 5 + Vite** (plain SPA, no SvelteKit)                                       | Smallest runtime and no SSR to operate. Hono serves the built files.                                                                   |
| PWA                               | **vite-plugin-pwa**                                                                 | Generates the manifest and a Workbox service worker that caches the app shell.                                                         |
| Map                               | **Leaflet** + OpenStreetMap tiles                                                   | No API key. OSM tile policy is fine at 2 users.                                                                                        |
| Calendar                          | **Hand-rolled** month grid + agenda (~150 lines of Svelte)                          | A few reservations per week doesn't justify a calendar library. Uses `Intl.DateTimeFormat` and native `<input type="datetime-local">`. |
| Lint / format                     | **Biome**                                                                           | One fast binary instead of eslint + prettier.                                                                                          |
| Deploy                            | **One Docker image** (API also serves the SPA) + `docker-compose.yml` with Postgres | A single container sits behind your existing reverse proxy, the same one Authentik is on.                                              |

---

## 3. Monorepo layout

```
shotgun/
├── apps/
│   ├── api/                  # Hono server
│   │   ├── src/
│   │   │   ├── index.ts          # app, routes mount, serveStatic(web dist)
│   │   │   ├── env.ts            # zod-parsed env, fail fast on boot
│   │   │   ├── db/
│   │   │   │   ├── schema.ts     # drizzle tables
│   │   │   │   └── client.ts
│   │   │   ├── auth.ts           # OIDC login/callback/logout + session middleware
│   │   │   └── routes/
│   │   │       ├── reservations.ts
│   │   │       ├── parking.ts
│   │   │       ├── costs.ts      # recurring + one-off expenses + monthly summary
│   │   │       └── fuel.ts       # odometer, fuel purchases, summary, settle
│   │   ├── drizzle/              # generated + hand-written SQL migrations
│   │   └── drizzle.config.ts
│   └── web/                  # Svelte 5 SPA + PWA
│       ├── src/
│       │   ├── main.ts, App.svelte, router.ts (hash or tiny history router)
│       │   ├── lib/api.ts        # fetch wrapper, 401 → /api/auth/login
│       │   ├── screens/  Home, Calendar, Map, CostsMonthly, CostsFuel, Settings
│       │   └── components/       # Sheet, MonthGrid, MoneyInput, KmInput, Avatar…
│       ├── public/icons/         # 192, 512, maskable-512, apple-touch-icon
│       └── vite.config.ts        # VitePWA({...}), proxy /api → :3000
├── packages/
│   └── shared/
│       ├── schemas.ts        # zod: Reservation, Parking, Expense, OdometerReading…
│       ├── costs.ts          # PURE money math (monthly + fuel) — the one thing with tests
│       └── costs.test.ts
├── .claude/
│   ├── settings.json         # Stop hook → refuse to end with uncommitted work
│   └── hooks/require-commit.sh
├── .githooks/commit-msg      # enforce Conventional Commits
├── AGENTS.md                 # source of truth for all agents
├── CLAUDE.md                 # `@AGENTS.md` (Claude Code import)
├── PRODUCT.md / DESIGN.md    # written by Impeccable (§7)
├── biome.json
├── Dockerfile
├── docker-compose.yml        # postgres:17 + app
├── .env.example
└── package.json              # "workspaces": ["apps/*", "packages/*"]
```

**Scripts** (root `package.json`):

- `dev`: runs `bun --filter '*' dev`, which starts the API on :3000 with `--watch` and Vite on :5173 with an `/api` proxy.
- `check`: runs `biome check . && bun --filter '*' typecheck && bun test`.
- `db:generate`, `db:migrate`: `drizzle-kit`.
- `prepare`: runs `git config core.hooksPath .githooks`, so the commit hook is active after the first `bun install`.

---

## 4. Data model (Postgres)

All money is stored as **integer cents** and distances as **integer km**. Never use floats for either.

```sql
users           (id uuid pk, oidc_sub text unique, name text, email text, color text, created_at)
sessions        (id text pk /*32 random bytes b64url*/, user_id fk, expires_at timestamptz)

reservations    (id, user_id fk, starts_at timestamptz, ends_at timestamptz, note text,
                 CHECK (ends_at > starts_at),
                 EXCLUDE USING gist (tstzrange(starts_at, ends_at) WITH &&))   -- needs btree_gist
                 -- DB rejects overlaps → API maps 23P01 to 409 "Already reserved by X"

parking_spots   (id, user_id fk, lat double, lng double, accuracy_m int, note text, created_at)
                 -- current spot = latest row; history comes free

recurring_costs (id, name, amount_cents int, interval text CHECK IN ('month','quarter','year'),
                 paid_by fk users, active_from date, active_to date null)
expenses        (id, name, amount_cents int, paid_by fk, spent_on date, category text)   -- one-offs

odometer_readings (id, user_id fk, km int, recorded_at timestamptz)
                 -- the segment (previous.km → this.km) is attributed to this.user_id
fuel_purchases  (id, paid_by fk, amount_cents int, liters numeric(6,2) null, odometer_km int null, bought_at)

settlements     (id, kind text CHECK IN ('monthly','fuel'),
                 period_start, period_end,                 -- month, or reading-id range for fuel
                 from_user fk, to_user fk, amount_cents int, settled_at, settled_by fk)
```

Odometer rule: a new `km` must be ≥ the latest reading. This is checked inside the insert transaction, and the API returns 422 with the last value if it fails.

---

## 5. Cost calculations (`packages/shared/costs.ts`, pure + tested)

### Monthly

1. Convert each active recurring cost to a monthly amount: month → ×1, quarter → ÷3, year → ÷12, rounded to the cent. The rounding remainder goes to the payer so the totals stay exact.
2. Add one-off expenses whose `spent_on` falls in the month.
3. Each person's share is total ÷ N (equal split). Their balance is what they paid minus their share.
4. Turn the balances into transfers. With two people this is a single transfer.
5. **Settle month** writes a `settlements` row. The UI then shows the month as "settled ✓ on <date>".

Worked example:

- Insurance €600/yr → €50/mo, tax €240/yr → €20/mo, permit €15/mo. Total €85.
- Brother pays all three. Each person's share is €42.50.
- **Sandor → Brother €42.50.**

### Fuel (settleable periods)

- A period runs from the last fuel settlement's closing reading up to the latest reading.
- km per person = the sum of the segments they logged.
- cost/km = fuel purchases in the period ÷ total km in the period.
- Each person owes their km × cost/km. Their balance is what they paid minus what they owe.

Worked example:

| Reading           | Who     | km driven |
| ----------------- | ------- | --------- |
| 10 000 (baseline) | —       | —         |
| 10 250            | Sandor  | 250       |
| 10 400            | Brother | 150       |
| 10 500            | Sandor  | 100       |

- Fuel bought: Brother €60, Sandor €15, so €75 total. Over 500 km that is **€0.15/km**.
- Sandor owes €52.50 and paid €15, so his balance is −€37.50. Brother owes €22.50 and paid €60, so his balance is +€37.50.
- **Settle** → Sandor pays Brother €37.50, and 10 500 becomes the next baseline.

> ponytail: actual-spend cost/km ignores the fuel left in the tank at the settle point. Over months this evens out. If it doesn't, switch to settling only at a full tank (`fuel_purchases.odometer_km` is already captured for that).

Tests (`costs.test.ts`, `bun test`):

- both worked examples above
- rounding remainder conservation (sum of shares == total)
- an empty period
- a single driver
- a period with km but no fuel

That is the only suite. Money is the one thing that must not silently break.

---

## 6. API (all under `/api`, JSON, session cookie)

```
GET  /auth/login            → redirect to Authentik (PKCE verifier + state in short-lived signed cookie)
GET  /auth/callback         → exchange code, upsert user by `sub`, create session, redirect /
POST /auth/logout           → delete session, redirect to Authentik end_session_endpoint
GET  /me

GET/POST/PATCH/DELETE /reservations?from&to        (409 on overlap; only owner may edit/delete)
GET  /parking/current       POST /parking           GET /parking/history?limit=20
GET/POST/PATCH/DELETE /costs/recurring              GET/POST/DELETE /costs/expenses
GET  /costs/monthly?month=2026-12                    POST /costs/monthly/settle {month}
GET/POST /fuel/readings     GET/POST /fuel/purchases
GET  /fuel/summary          (open period)            POST /fuel/settle
```

- **Sessions:** cookie `sid` with `HttpOnly; Secure; SameSite=Lax`, valid for 30 days and refreshed on use.
- **CSRF:** `SameSite=Lax` plus requiring `Content-Type: application/json` on mutations is enough here.
- **Authorization:** handled by Authentik, which binds the application to the `shotgun` group. The app trusts any successful login, so there is no role system to build.
- **Env** (zod-validated at boot):
  - `DATABASE_URL`
  - `PUBLIC_URL`
  - `OIDC_ISSUER` (`https://auth.example.com/application/o/shotgun/`)
  - `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`
  - `SESSION_SECRET`

**Authentik setup** (documented in the README):

1. Create an _OAuth2/OpenID Provider_ of type **confidential**.
2. Set the redirect URI to `${PUBLIC_URL}/api/auth/callback`.
3. Use scopes `openid profile email` and an RS256 signing key.
4. Create an _Application_ with slug `shotgun`.
5. Add a _policy binding_ to the `shotgun` group.

---

## 7. Design: Impeccable

The Impeccable skill isn't installed on this machine yet. Install it per project and commit it, so every agent in the repo gets it:

```bash
cd shotgun && npx impeccable install        # choose Claude Code (+ others you use), project scope, accept the design hook
```

Workflow, which is also written into AGENTS.md:

1. **`/impeccable init`** → writes `PRODUCT.md`. Feed it this context:
   > Two brothers share one car. Used one-handed on a phone, often standing next to the car or in a parking garage with poor signal. The top tasks take under 10 seconds: "where is the car", "is it free Saturday", "log km", "what do I owe". Money must be unambiguous. Dutch/English locale, €.
2. **`/impeccable design`** per screen, in this order: Home → Calendar → Map/park flow → Fuel → Monthly → Settings. Go code-led (build directly). A two-user utility doesn't need mockup rounds.
3. **`/impeccable document`** once Home + Calendar exist, so `DESIGN.md` locks the tokens.
4. **`/impeccable critique`** after each screen, and **`/impeccable audit`** before calling a phase done (a11y, responsive, perf).

Seed direction for the direction picker. Impeccable decides the final look.

- **"Glovebox"** concept: a calm, utilitarian instrument-panel feel.
  - Big tabular numerals for km and €.
  - One accent color per brother, reused for calendar blocks, map pins and balances.
  - Light and dark themes.
- **Navigation:** bottom nav with 4 tabs — **Home · Calendar · Map · Costs**. Costs has a segmented `Monthly | Fuel` switch, and Settings sits behind the avatar.
- **Home is the dashboard:**
  - who has the car now and who has it next
  - a mini map of the last parking spot
  - "Log km" and "I parked here" as primary actions
  - your open balance
- **Mobile-first:** 44px touch targets, `env(safe-area-inset-*)`, bottom sheets for create/edit, and `inputmode="numeric"` for km and money.

---

## 8. PWA specifics

- **Manifest:**
  - `name: "Shotgun"`, `short_name: "Shotgun"`
  - `display: standalone`, `start_url: "/"`, `scope: "/"`
  - `theme_color` / `background_color` taken from `DESIGN.md`
  - icons at 192, 512 and 512 maskable
- **iOS:** `apple-touch-icon`, `apple-mobile-web-app-capable`, and a status-bar meta tag.
- **Service worker:** precache the app shell. `/api/*` is **NetworkOnly**, so the app never shows a stale "where is the car".
- **HTTPS is required** for both geolocation and installability. In dev, test on a phone through the reverse proxy or `vite --host` + `mkcert`.
- **Geolocation:** `getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 })`.
  - Always show the pin for confirmation and allow dragging it, because underground GPS is poor.
  - If the user denies permission, fall back to "tap the map to place the pin".
- **Navigate button:** `https://www.google.com/maps/dir/?api=1&destination=lat,lng`, which Apple and Android both handle.

---

## 9. Agent files and the commit discipline

### `AGENTS.md` (single source of truth)

```markdown
# Shotgun — agent guide

Car-sharing PWA for two people. Bun monorepo: apps/api (Hono+Drizzle+Postgres, Authentik OIDC),
apps/web (Svelte 5 + Vite + vite-plugin-pwa + Leaflet), packages/shared (zod schemas + cost math).
Read PLAN.md for scope; PRODUCT.md and DESIGN.md for UI decisions.

## Commands

- `docker compose up -d db` then `bun run dev` (api :3000, web :5173 proxies /api)
- `bun run check` — biome + typecheck + tests. Must pass before every commit.
- `bun run db:generate` after editing apps/api/src/db/schema.ts; commit the SQL with the schema change.

## Rules

- Money = integer cents, distance = integer km. No floats in storage or math.
- All cost logic lives in packages/shared/costs.ts as pure functions with tests. Routes only load data and call it.
- Validate every request body with the shared zod schema (`zValidator`).
- Invariants belong in Postgres where possible (overlap = exclusion constraint, CHECKs).
- No new dependency without a one-line reason in the commit body.
- UI work: use the Impeccable skill (`/impeccable design|critique|audit`). Follow DESIGN.md tokens; no raw hex in components.

## Commits — mandatory

Commit after every working, verified step. Never end a session with uncommitted changes (a Stop hook enforces this).

- Format: Conventional Commits `type(scope): imperative summary` ≤ 72 chars.
  types: feat fix refactor perf test docs build ci chore style
  scopes: api web shared db auth pwa design infra docs
- One logical change per commit. Schema + migration + route that needs it = one commit; unrelated formatting = separate commit.
- Body (wrap 72): WHY the change was made and any decision/tradeoff. Not a file list.
- Run `bun run check` first. Never commit failing checks, secrets, or `.env`.
- Good: `feat(fuel): attribute km segments to the driver who logged them`
- Bad: `update files`, `wip`, `fix stuff`, `feat: add things and also refactor`
```

### `CLAUDE.md`

```markdown
@AGENTS.md
```
Claude Code expands `@` imports, so there is one source and no drift. Codex, Cursor and others read `AGENTS.md` directly.

### Enforcement: three layers, all tiny

1. **`.githooks/commit-msg`** rejects messages that aren't Conventional Commits (this applies to humans too):

   ```sh
   #!/bin/sh
   grep -qE '^(feat|fix|refactor|perf|test|docs|build|ci|chore|style|revert)(\([a-z-]+\))?!?: .{1,72}$' "$1" \
     || { echo "✗ Conventional Commit required: type(scope): summary" >&2; exit 1; }
   ```
2. **`.githooks/pre-commit`** runs `bun run check`.
3. **Claude Code Stop hook** means the agent can't finish a turn with a dirty tree, so it must commit.

   `.claude/settings.json`:

   ```json
   { "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": ".claude/hooks/require-commit.sh" } ] } ] } }
   ```

   `.claude/hooks/require-commit.sh`:

   ```sh
   #!/bin/sh
   # stop_hook_active=true means we already blocked once this turn → let it stop (no loop)
   cat | grep -q '"stop_hook_active":true' && exit 0
   [ -z "$(git status --porcelain)" ] && exit 0
   echo "Uncommitted changes. Run bun run check, then commit them as Conventional Commits (see AGENTS.md)." >&2
   exit 2
   ```

---

## 10. Build phases (each item is one or a few commits)

**Phase 0: skeleton**

- `chore: init bun workspace, biome, tsconfig`
- `chore(infra): add commit-msg/pre-commit hooks and Claude Stop hook`
- `docs: add AGENTS.md, CLAUDE.md, PLAN.md`
- `build(infra): docker-compose postgres + Dockerfile`
- `chore(design): install impeccable` → `/impeccable init` → `docs(design): add PRODUCT.md`

**Phase 1: auth and shell**

- `feat(db): users and sessions tables`
- `feat(auth): authentik OIDC login with PKCE and cookie sessions`
- `feat(web): app shell, router, bottom nav, api client with 401 redirect`
- `feat(pwa): manifest, icons, app-shell service worker`
- **Verify:** log in through Authentik, then install to the home screen on a phone.

**Phase 2: calendar**

- `feat(db): reservations with overlap exclusion constraint`
- `feat(api): reservation CRUD, 409 on overlap`
- `feat(web): month grid + agenda + reservation sheet` (Impeccable design → critique)
- `docs(design): add DESIGN.md` (`/impeccable document`)

**Phase 3: parking**

- `feat(api): parking spots`
- `feat(web): map screen, "I parked here" with geolocation + draggable pin, navigate link`

**Phase 4: costs**

- `feat(shared): monthly + fuel cost math with tests`. Write this **first** in the phase.
- `feat(api): recurring costs, expenses, monthly summary + settle`
- `feat(api): odometer readings, fuel purchases, fuel summary + settle`
- `feat(web): costs screen with Monthly | Fuel tabs, log-km and add-fuel sheets`

**Phase 5: home and polish**

- `feat(web): home dashboard (now/next, last spot, balances, quick actions)`
- `/impeccable audit` → `fix(web): …` commits per finding
- `docs: README with Authentik setup and deploy`

**Done when** both brothers can, from the installed app on their phones:

1. log in through Authentik
2. reserve the car, and see the other's reservation get rejected when it overlaps
3. mark where the car is parked
4. log km and fuel, and see the fuel balance
5. see the monthly cost split
6. settle both

---

## Later, when actually wanted

- **iCal feed:** `/api/calendar.ics?token=…` so reservations show in the phone's own calendar. About 40 lines.
- **Web Push** when the other person reserves the car. Needs VAPID keys and a `push_subscriptions` table.
- **Uneven split:** a `users.share_pct` column. `costs.ts` already takes shares as an input, so no rewrite.
