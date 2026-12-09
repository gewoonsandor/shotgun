import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PUBLIC_URL: z.string().url(),
  OIDC_ISSUER: z.string().url().optional(),
  OIDC_CLIENT_ID: z.string().optional(),
  OIDC_CLIENT_SECRET: z.string().optional(),
  SESSION_SECRET: z.string().min(16),
  DEV_LOGIN: z.string().optional(),
  PORT: z.coerce.number().default(3000),
  WEB_DIST: z.string().default(new URL("../../web/dist", import.meta.url).pathname),
  NODE_ENV: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:", z.prettifyError(parsed.error));
  process.exit(1);
}
export const env = parsed.data;

if (env.DEV_LOGIN && env.NODE_ENV === "production") {
  console.error("DEV_LOGIN must not be set in production");
  process.exit(1);
}
if (!env.DEV_LOGIN && !(env.OIDC_ISSUER && env.OIDC_CLIENT_ID && env.OIDC_CLIENT_SECRET)) {
  console.error("Set OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET (or DEV_LOGIN=1 locally)");
  process.exit(1);
}
