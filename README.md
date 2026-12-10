# Shotgun

Share a car with one other person: reservations calendar, a "the car is parked here" map pin, monthly cost split and per-km fuel settlement. Installable PWA. See [PLAN.md](PLAN.md).

## Develop

```sh
cp .env.example .env          # set DEV_LOGIN=1 to skip Authentik locally
docker compose up -d db
bun install
bun run db:migrate            # export DATABASE_URL first, or use `bun --env-file=.env`
bun run dev                   # api :3000, web :5173 (open http://localhost:5173/api/auth/login?as=You, then ?as=Brother in another browser)
bun run check                 # biome + typecheck + tests
```
With Nix: `direnv allow` (or `nix develop`) gives you bun, biome, postgres and the right `BIOME_BINARY` and `DATABASE_URL`. The npm Biome binary can't run on NixOS, which is why the flake points at the nixpkgs one.

## Authentik

1. Applications > Providers > create **OAuth2/OpenID**, client type **Confidential**.
2. Redirect URI (strict): `${PUBLIC_URL}/api/auth/callback`. Scopes: `openid profile email`. Pick an RS256 signing key.
3. Create an **Application** with slug `shotgun`, bind it to the provider, and add a **policy binding** to the group that holds you two. Authentik is the only access control; the app admits anyone who logs in.
4. `.env`: `OIDC_ISSUER=https://auth.example.com/application/o/shotgun/`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `PUBLIC_URL`, `SESSION_SECRET` (32+ random chars).

## Deploy

```sh
docker compose --profile prod up -d --build
```
Put it behind your HTTPS reverse proxy. HTTPS is required for geolocation and for installing the PWA. Never set `DEV_LOGIN` in production (the app refuses to start if `NODE_ENV=production`).

## Install on a phone

Open the site in Chrome/Safari > Add to Home Screen.

## Offline

The installed app works offline for logging the odometer and marking the parking spot. They are saved in IndexedDB with a client-made id and sync when you're back online (on reconnect and when the app is opened; iOS has no background sync). If the server rejects one at sync (e.g. the odometer went backwards because the other person logged a higher value), it shows up in the bar at the top with a Discard button. Last-loaded screens are cached for reading. Reservations and all money actions (fuel purchases, expenses, fixed costs, settling) need a connection on purpose.
