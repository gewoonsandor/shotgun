import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { HTTPException } from "hono/http-exception";
import { authRoutes, requireUser } from "./auth";
import { db } from "./db/client";
import { users } from "./db/schema";
import { env } from "./env";
import { costRoutes } from "./routes/costs";
import { fuelRoutes } from "./routes/fuel";
import { parkingRoutes } from "./routes/parking";
import { reservationRoutes } from "./routes/reservations";

const api = new Hono<{ Variables: { user: typeof users.$inferSelect } }>()
  .route("/auth", authRoutes)
  .use(requireUser)
  .get("/me", (c) => c.json({ id: c.var.user.id, name: c.var.user.name, color: c.var.user.color }))
  .get("/users", async (c) =>
    c.json(
      (await db.select().from(users).orderBy(users.createdAt)).map((u) => ({
        id: u.id,
        name: u.name,
        color: u.color,
      })),
    ),
  )
  .route("/reservations", reservationRoutes)
  .route("/parking", parkingRoutes)
  .route("/costs", costRoutes)
  .route("/fuel", fuelRoutes);

export type Api = typeof api;

const app = new Hono()
  .route("/api", api)
  .use("*", serveStatic({ root: env.WEB_DIST }))
  .get("*", serveStatic({ path: `${env.WEB_DIST}/index.html` }));

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Server error" }, 500);
});

export default { port: env.PORT, fetch: app.fetch };
