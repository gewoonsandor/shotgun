import { reservationInput } from "@shotgun/shared";
import { and, asc, eq, gt, lt } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AuthUser } from "../auth";
import { db } from "../db/client";
import { reservations, users } from "../db/schema";
import { body, pgCode, query } from "../http";

const range = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});

async function conflict(startsAt: Date, endsAt: Date) {
  const [row] = await db
    .select({ name: users.name })
    .from(reservations)
    .innerJoin(users, eq(users.id, reservations.userId))
    .where(and(lt(reservations.startsAt, endsAt), gt(reservations.endsAt, startsAt)))
    .limit(1);
  return new HTTPException(409, { message: `Already reserved by ${row?.name ?? "someone"}` });
}

async function save<T>(input: { startsAt: string; endsAt: string }, run: () => Promise<T>) {
  try {
    return await run();
  } catch (e) {
    if (pgCode(e) === "23P01")
      throw await conflict(new Date(input.startsAt), new Date(input.endsAt));
    throw e;
  }
}

export const reservationRoutes = new Hono<{ Variables: { user: AuthUser } }>()
  .get("/", async (c) => {
    const { from, to } = query(c, range);
    const conds = [
      from ? gt(reservations.endsAt, new Date(from)) : undefined,
      to ? lt(reservations.startsAt, new Date(to)) : undefined,
    ];
    return c.json(
      await db
        .select({
          id: reservations.id,
          userId: reservations.userId,
          startsAt: reservations.startsAt,
          endsAt: reservations.endsAt,
          note: reservations.note,
        })
        .from(reservations)
        .where(and(...conds))
        .orderBy(asc(reservations.startsAt)),
    );
  })
  .post("/", async (c) => {
    const input = await body(c, reservationInput);
    const [row] = await save(input, () =>
      db
        .insert(reservations)
        .values({
          userId: c.var.user.id,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          note: input.note,
        })
        .returning(),
    );
    return c.json(row, 201);
  })
  .patch("/:id", async (c) => {
    const input = await body(c, reservationInput);
    const [row] = await save(input, () =>
      db
        .update(reservations)
        .set({
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          note: input.note,
        })
        .where(and(eq(reservations.id, c.req.param("id")), eq(reservations.userId, c.var.user.id)))
        .returning(),
    );
    if (!row) throw new HTTPException(404, { message: "Not found or not yours" });
    return c.json(row);
  })
  .delete("/:id", async (c) => {
    const rows = await db
      .delete(reservations)
      .where(and(eq(reservations.id, c.req.param("id")), eq(reservations.userId, c.var.user.id)))
      .returning({ id: reservations.id });
    if (!rows.length) throw new HTTPException(404, { message: "Not found or not yours" });
    return c.json({ ok: true });
  });
