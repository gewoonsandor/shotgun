# Shotgun

Share a car with a few people (built for two, works for more): a reservations calendar, a "the car is parked here" map pin, a monthly cost split and per-km fuel settlement. A small self-hosted web app you can install on your phone (PWA), with login through your own [Authentik](https://goauthentik.io/).

> **Disclaimer:** this project was written entirely by AI (Claude, via Claude Code), directed by a human who reviewed the behaviour but not every line. It runs fine for its author's two-person use. Read the code and test it before trusting it with anything that matters, and expect rough edges.

## Features

- **Calendar:** reserve the car for a time range. Overlaps are rejected by a Postgres exclusion constraint.
- **Parking map:** one tap saves the current GPS position (drag the pin to correct it), with a note and a Navigate link. OpenStreetMap, no API key.
- **Monthly costs:** fixed costs (insurance, tax, permit, per month/quarter/year) plus one-off expenses, split equally, with a "who owes whom" sentence and a Settle button.
- **Fuel costs:** log the odometer; km are attributed to whoever logged them, fuel purchases are summed, and each person's balance follows from cost per km. Settle closes the period.
- **Installable and offline-tolerant:** logging km and marking the parking spot work offline and sync later. Reservations and money actions need a connection on purpose.
- **Light and dark** theme follows the phone.

## Stack

Bun monorepo. API: Hono + Drizzle + Postgres, Authentik via OIDC (PKCE). Web: Svelte 5 + Vite + vite-plugin-pwa + Leaflet. Shared zod schemas and the (tested) cost maths live in `packages/shared`. One Docker image serves both. Scope and decisions: [PLAN.md](PLAN.md).

## Run it locally

```sh
cp .env.example .env          # set DEV_LOGIN=1 to skip Authentik locally
docker compose up -d db
bun install
set -a; . ./.env; set +a      # bun only auto-loads .env from the cwd
bun run db:migrate
bun run dev                   # api :3000, web :5173
```
Open `http://localhost:5173/api/auth/login?as=You`, and `?as=Brother` in another browser for the second person. `bun run check` runs lint, typecheck and tests.

With Nix: `direnv allow` (or `nix develop`) provides bun, biome, postgres and the right `BIOME_BINARY` and `DATABASE_URL`. The npm Biome binary can't run on NixOS, which is why the flake points at the nixpkgs one.

## Authentik

1. Applications > Providers > create **OAuth2/OpenID**, client type **Confidential**.
2. Redirect URI (strict): `${PUBLIC_URL}/api/auth/callback`. Scopes: `openid profile email`. Pick an RS256 signing key.
3. Create an **Application** with slug `shotgun`, bind it to the provider, and add a **policy binding** to the group that holds you two. Authentik is the only access control: the app admits anyone who logs in.
4. `.env`: `OIDC_ISSUER=https://auth.example.com/application/o/shotgun/`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `PUBLIC_URL`, `SESSION_SECRET` (32+ random chars).

## Deploy

```sh
docker compose --profile prod up -d --build
```
Put it behind an HTTPS reverse proxy. HTTPS is required for geolocation and for installing the PWA. Never set `DEV_LOGIN` in production (the app refuses to start with it when `NODE_ENV=production`). On a phone: open the site, then Add to Home Screen.

The image is Node-only (the server runs an esbuild bundle), so it works on old CPUs without SSE4.2, where Bun can't run. Bun is only used for local development and tests.

## Offline

Odometer readings and parking spots are saved in IndexedDB with a client-made id and sync on reconnect and when the app is opened (iOS has no background sync). If the server rejects one at sync, for example because the other person logged a higher odometer value, it shows in the bar at the top with a Discard button. The last loaded screens are cached for reading.

## Contributing

Conventional Commits are enforced by a git hook (`.githooks`, activated by `bun install`). Agent instructions are in [AGENTS.md](AGENTS.md). The UI was built with the [Impeccable](https://impeccable.style) design skill; install it with `npx impeccable install` if you want to continue that way (`PRODUCT.md` and `DESIGN.md` hold the context).

## License

[MIT](LICENSE)
