# Shotgun — agent guide

Car-sharing PWA for a small group (built for two, works for more). Bun monorepo: apps/api (Hono+Drizzle+Postgres, Authentik OIDC),
apps/web (Svelte 5 + Vite + vite-plugin-pwa + Leaflet), packages/shared (zod schemas + cost math).
Read PLAN.md for scope; PRODUCT.md and DESIGN.md for UI decisions.

## Commands

- `docker compose up -d db` then `bun run dev` (api :3000, web :5173 proxies /api)
- `bun run check` — biome + typecheck + tests. Must pass before every commit.
- `bun run db:generate` after editing apps/api/src/db/schema.ts; commit the SQL with the schema change.
- Local login without Authentik: set `DEV_LOGIN=1` (never in production).
- Dependencies: change them with bun, then run `scripts/npm-lock.sh` and commit `package-lock.json`. The Docker image builds with npm and runs on Node (no Bun in the image: target servers may lack SSE4.2). Keep server code runtime-neutral (no `Bun.*`, no `hono/bun`).

## Rules

- Money = integer cents, distance = integer km. No floats in storage or math.
- All cost logic lives in packages/shared/src/costs.ts as pure functions with tests. Routes only load data and call it.
- Validate every request body with the shared zod schema.
- Invariants belong in Postgres where possible (overlap = exclusion constraint, CHECKs).
- No new dependency without a one-line reason in the commit body.
- UI work: use the Impeccable skill (`/impeccable design|critique|audit`). Follow DESIGN.md tokens (CSS variables in apps/web/src/app.css); no raw hex in components.

## Commits — mandatory

Commit after every working, verified step. Never end a session with uncommitted changes (a Stop hook enforces this).

- Format: Conventional Commits `type(scope): imperative summary` <= 72 chars.
  types: feat fix refactor perf test docs build ci chore style
  scopes: api web shared db auth pwa design infra docs
- One logical change per commit. Schema + migration + route that needs it = one commit; unrelated formatting = separate commit.
- Body (wrap 72): WHY the change was made and any decision/tradeoff. Not a file list.
- Run `bun run check` first. Never commit failing checks, secrets, or `.env`.
- Good: `feat(fuel): attribute km segments to the driver who logged them`
- Bad: `update files`, `wip`, `fix stuff`, `feat: add things and also refactor`
