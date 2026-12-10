import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";

export async function body<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  if (!c.req.header("content-type")?.includes("application/json")) {
    throw new HTTPException(415, { message: "JSON required" });
  }
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success)
    throw new HTTPException(422, { message: r.error.issues[0]?.message ?? "Invalid" });
  return r.data;
}

export function query<S extends z.ZodType>(c: Context, schema: S): z.infer<S> {
  const r = schema.safeParse(c.req.query());
  if (!r.success)
    throw new HTTPException(422, { message: r.error.issues[0]?.message ?? "Invalid" });
  return r.data;
}

/** pg error code, whether raw or wrapped by drizzle (`cause`). */
export function pgCode(e: unknown): string | undefined {
  const x = e as { code?: string; cause?: { code?: string } };
  return x?.code ?? x?.cause?.code;
}

/** Client-supplied event time, never in the future. */
export const clientTime = (iso?: string) =>
  iso ? new Date(Math.min(Date.parse(iso), Date.now())) : undefined;
