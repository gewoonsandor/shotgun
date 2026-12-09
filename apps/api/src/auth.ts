import { and, eq, gt } from "drizzle-orm";
import { Hono } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import * as oidc from "openid-client";
import { db } from "./db/client";
import { sessions, users } from "./db/schema";
import { env } from "./env";

const SESSION_DAYS = 30;
const COLORS = ["#2f6fed", "#e8590c", "#2b9348", "#9c36b5", "#c2255c", "#0b7285"];
const secure = env.PUBLIC_URL.startsWith("https:");
const cookieBase = { httpOnly: true, secure, sameSite: "Lax", path: "/" } as const;

export type AuthUser = typeof users.$inferSelect;
type Env = { Variables: { user: AuthUser } };

async function createSession(userId: string): Promise<string> {
  const id = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  await db
    .insert(sessions)
    .values({ id, userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) });
  return id;
}

async function upsertUser(sub: string, name: string, email: string | null): Promise<AuthUser> {
  const existing = await db.query.users.findFirst({ where: eq(users.oidcSub, sub) });
  if (existing) return existing;
  const count = (await db.select({ id: users.id }).from(users)).length;
  const [row] = await db
    .insert(users)
    .values({ oidcSub: sub, name, email, color: COLORS[count % COLORS.length] as string })
    .returning();
  return row as AuthUser;
}

async function startSession(c: Parameters<typeof setCookie>[0], user: AuthUser) {
  const sid = await createSession(user.id);
  setCookie(c, "sid", sid, { ...cookieBase, maxAge: SESSION_DAYS * 86400 });
}

let configP: Promise<oidc.Configuration> | undefined;
function oidcConfig() {
  configP ??= oidc.discovery(
    new URL(env.OIDC_ISSUER as string),
    env.OIDC_CLIENT_ID as string,
    env.OIDC_CLIENT_SECRET,
    undefined,
    env.OIDC_ISSUER?.startsWith("http:") ? { execute: [oidc.allowInsecureRequests] } : undefined,
  );
  return configP;
}
const redirectUri = `${env.PUBLIC_URL}/api/auth/callback`;

export const authRoutes = new Hono()
  .get("/login", async (c) => {
    if (env.DEV_LOGIN) {
      // Local-only: log in as ?as=<name> without an IdP.
      const name = c.req.query("as") || "dev";
      await startSession(c, await upsertUser(`dev:${name}`, name, null));
      return c.redirect("/");
    }
    const config = await oidcConfig();
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: redirectUri,
      scope: "openid profile email",
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
    });
    await setSignedCookie(c, "oidc", `${verifier}.${state}`, env.SESSION_SECRET, {
      ...cookieBase,
      maxAge: 600,
    });
    return c.redirect(url.href);
  })
  .get("/callback", async (c) => {
    const saved = await getSignedCookie(c, env.SESSION_SECRET, "oidc");
    deleteCookie(c, "oidc", { path: "/" });
    if (!saved) throw new HTTPException(400, { message: "Login expired, try again" });
    const [pkceCodeVerifier, expectedState] = saved.split(".");
    const config = await oidcConfig();
    const tokens = await oidc
      .authorizationCodeGrant(
        config,
        new URL(`${redirectUri}?${new URL(c.req.url).searchParams}`),
        {
          pkceCodeVerifier,
          expectedState,
        },
      )
      .catch(() => {
        throw new HTTPException(401, { message: "Login failed" });
      });
    const claims = tokens.claims();
    if (!claims) throw new HTTPException(401, { message: "No ID token" });
    const name = String(claims.name ?? claims.preferred_username ?? claims.email ?? "Driver");
    await startSession(c, await upsertUser(claims.sub, name, (claims.email as string) ?? null));
    return c.redirect("/");
  })
  .post("/logout", async (c) => {
    const sid = getCookie(c, "sid");
    if (sid) await db.delete(sessions).where(eq(sessions.id, sid));
    deleteCookie(c, "sid", { path: "/" });
    return c.json({ ok: true });
  });

export const requireUser = createMiddleware<Env>(async (c, next) => {
  const sid = getCookie(c, "sid");
  const row = sid
    ? await db
        .select({ user: users })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())))
        .then((r) => r[0])
    : undefined;
  if (!row) throw new HTTPException(401, { message: "Not signed in" });
  c.set("user", row.user);
  await next();
});
