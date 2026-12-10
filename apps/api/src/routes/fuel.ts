import { fuelPurchaseInput, fuelSummary, readingInput } from "@shotgun/shared";
import { and, desc, eq, isNotNull, isNull, max } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AuthUser } from "../auth";
import { db } from "../db/client";
import { fuelPurchases, odometerReadings, settlements, users } from "../db/schema";
import { body, clientTime } from "../http";

type V = { Variables: { user: AuthUser } };

async function loadOpen() {
  const userIds = (await db.select({ id: users.id }).from(users).orderBy(users.createdAt)).map(
    (u) => u.id,
  );
  const [readings, purchases, [base]] = await Promise.all([
    db
      .select()
      .from(odometerReadings)
      .where(isNull(odometerReadings.settlementId))
      .orderBy(desc(odometerReadings.km)),
    db
      .select()
      .from(fuelPurchases)
      .where(isNull(fuelPurchases.settlementId))
      .orderBy(desc(fuelPurchases.boughtAt)),
    db
      .select({ km: max(odometerReadings.km) })
      .from(odometerReadings)
      .where(isNotNull(odometerReadings.settlementId)),
  ]);
  const summary = fuelSummary({
    userIds,
    baselineKm: base?.km ?? null,
    readings: readings.map((r) => ({ userId: r.userId, km: r.km })),
    purchases: purchases.map((p) => ({ paidBy: p.paidBy, amountCents: p.amountCents })),
  });
  return { summary, readings, purchases };
}

export const fuelRoutes = new Hono<V>()
  .get("/summary", async (c) => c.json(await loadOpen()))
  .get("/history", async (c) =>
    c.json(
      await db
        .select()
        .from(settlements)
        .where(eq(settlements.kind, "fuel"))
        .orderBy(desc(settlements.settledAt))
        .limit(20),
    ),
  )
  .post("/readings", async (c) => {
    const { km, id, recordedAt } = await body(c, readingInput);
    if (id) {
      const [dup] = await db.select().from(odometerReadings).where(eq(odometerReadings.id, id));
      if (dup) return c.json(dup); // retried offline upload
    }
    const [last] = await db.select({ km: max(odometerReadings.km) }).from(odometerReadings);
    if (last?.km != null && km < last.km) {
      throw new HTTPException(422, { message: `Must be at least ${last.km} km (last reading)` });
    }
    const [row] = await db
      .insert(odometerReadings)
      .values({ km, id, recordedAt: clientTime(recordedAt), userId: c.var.user.id })
      .returning();
    return c.json(row, 201);
  })
  .delete("/readings/:id", async (c) => {
    // Typo fix: only your own, still-open reading.
    const rows = await db
      .delete(odometerReadings)
      .where(
        and(
          eq(odometerReadings.id, c.req.param("id")),
          eq(odometerReadings.userId, c.var.user.id),
          isNull(odometerReadings.settlementId),
        ),
      )
      .returning({ id: odometerReadings.id });
    if (!rows.length) throw new HTTPException(404, { message: "Not found, not yours, or settled" });
    return c.json({ ok: true });
  })
  .post("/purchases", async (c) => {
    const input = await body(c, fuelPurchaseInput);
    const [row] = await db
      .insert(fuelPurchases)
      .values({
        paidBy: c.var.user.id,
        amountCents: input.amountCents,
        liters: input.liters == null ? null : String(input.liters),
      })
      .returning();
    return c.json(row, 201);
  })
  .delete("/purchases/:id", async (c) => {
    const rows = await db
      .delete(fuelPurchases)
      .where(
        and(
          eq(fuelPurchases.id, c.req.param("id")),
          eq(fuelPurchases.paidBy, c.var.user.id),
          isNull(fuelPurchases.settlementId),
        ),
      )
      .returning({ id: fuelPurchases.id });
    if (!rows.length) throw new HTTPException(404, { message: "Not found, not yours, or settled" });
    return c.json({ ok: true });
  })
  .post("/settle", async (c) =>
    db.transaction(async (tx) => {
      // Serialize concurrent settles; re-read inside the lock via loadOpen on the pool is fine
      // for 2 users, so keep it simple: compute, then close all open rows.
      const { summary, readings, purchases } = await loadOpen();
      if (!readings.length && !purchases.length) {
        throw new HTTPException(422, { message: "Nothing to settle" });
      }
      const [s] = await tx
        .insert(settlements)
        .values({ kind: "fuel", transfers: summary.transfers, settledBy: c.var.user.id })
        .returning();
      const id = (s as { id: string }).id;
      await tx
        .update(odometerReadings)
        .set({ settlementId: id })
        .where(isNull(odometerReadings.settlementId));
      await tx
        .update(fuelPurchases)
        .set({ settlementId: id })
        .where(isNull(fuelPurchases.settlementId));
      return c.json(s, 201);
    }),
  );
