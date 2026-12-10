import { parkingInput } from "@shotgun/shared";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { AuthUser } from "../auth";
import { db } from "../db/client";
import { parkingSpots } from "../db/schema";
import { body, clientTime } from "../http";

export const parkingRoutes = new Hono<{ Variables: { user: AuthUser } }>()
  .get("/current", async (c) => {
    const [row] = await db
      .select()
      .from(parkingSpots)
      .orderBy(desc(parkingSpots.createdAt))
      .limit(1);
    return c.json(row ?? null);
  })
  .get("/history", async (c) =>
    c.json(await db.select().from(parkingSpots).orderBy(desc(parkingSpots.createdAt)).limit(20)),
  )
  .post("/", async (c) => {
    const { id, createdAt, ...input } = await body(c, parkingInput);
    const [row] = await db
      .insert(parkingSpots)
      .values({ ...input, id, createdAt: clientTime(createdAt), userId: c.var.user.id })
      .onConflictDoNothing()
      .returning();
    if (row) return c.json(row, 201);
    // Same id already stored: a retried offline upload.
    return c.json(
      (
        await db
          .select()
          .from(parkingSpots)
          .where(eq(parkingSpots.id, id as string))
      )[0],
    );
  });
