import {
  expenseInput,
  type MonthlySummary,
  month,
  monthlySummary,
  recurringInput,
  settleMonthInput,
} from "@shotgun/shared";
import { and, desc, eq, lt } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AuthUser } from "../auth";
import { db } from "../db/client";
import { expenses, recurringCosts, settlements, users } from "../db/schema";
import { body, query } from "../http";

type V = { Variables: { user: AuthUser } };

async function loadMonth(m: string) {
  // Only people who had joined by the end of that month share its costs.
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const joinedBefore = new Date(Date.UTC(y, mo, 1));
  const userIds = (
    await db
      .select({ id: users.id })
      .from(users)
      .where(lt(users.createdAt, joinedBefore))
      .orderBy(users.createdAt)
  ).map((u) => u.id);
  const [recurring, oneOffs] = await Promise.all([
    db.select().from(recurringCosts),
    db.select().from(expenses),
  ]);
  const summary: MonthlySummary = monthlySummary({
    month: m,
    userIds,
    recurring: recurring.map((r) => ({
      ...r,
      interval: r.interval as "month" | "quarter" | "year",
    })),
    expenses: oneOffs,
  });
  const settled = await db.query.settlements.findFirst({
    where: and(eq(settlements.kind, "monthly"), eq(settlements.period, m)),
  });
  return { summary, settledAt: settled?.settledAt ?? null };
}

export const costRoutes = new Hono<V>()
  .get("/recurring", async (c) =>
    c.json(await db.select().from(recurringCosts).orderBy(recurringCosts.name)),
  )
  .post("/recurring", async (c) => {
    const input = await body(c, recurringInput);
    const [row] = await db
      .insert(recurringCosts)
      .values({ ...input, activeTo: input.activeTo ?? null, paidBy: c.var.user.id })
      .returning();
    return c.json(row, 201);
  })
  .delete("/recurring/:id", async (c) => {
    await db.delete(recurringCosts).where(eq(recurringCosts.id, c.req.param("id")));
    return c.json({ ok: true });
  })
  .get("/expenses", async (c) => {
    const { month: m } = query(c, z.object({ month }));
    const rows = await db.select().from(expenses).orderBy(desc(expenses.spentOn));
    return c.json(rows.filter((r) => r.spentOn.startsWith(m)));
  })
  .post("/expenses", async (c) => {
    const input = await body(c, expenseInput);
    const [row] = await db
      .insert(expenses)
      .values({ ...input, paidBy: c.var.user.id })
      .returning();
    return c.json(row, 201);
  })
  .delete("/expenses/:id", async (c) => {
    const rows = await db
      .delete(expenses)
      .where(and(eq(expenses.id, c.req.param("id")), eq(expenses.paidBy, c.var.user.id)))
      .returning({ id: expenses.id });
    if (!rows.length) throw new HTTPException(404, { message: "Not found or not yours" });
    return c.json({ ok: true });
  })
  .get("/monthly", async (c) => {
    const { month: m } = query(c, z.object({ month }));
    return c.json(await loadMonth(m));
  })
  .post("/monthly/settle", async (c) => {
    const { month: m } = await body(c, settleMonthInput);
    const { summary, settledAt } = await loadMonth(m);
    if (settledAt) throw new HTTPException(409, { message: "Month already settled" });
    const [row] = await db
      .insert(settlements)
      .values({
        kind: "monthly",
        period: m,
        transfers: summary.transfers,
        settledBy: c.var.user.id,
      })
      .returning();
    return c.json(row, 201);
  });
