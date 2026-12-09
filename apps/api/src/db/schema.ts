import type { Transfer } from "@shotgun/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const userRef = (name: string) =>
  uuid(name)
    .notNull()
    .references(() => users.id);
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const users = pgTable("users", {
  id: id(),
  oidcSub: text("oidc_sub").notNull().unique(),
  name: text("name").notNull(),
  email: text("email"),
  color: text("color").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: userRef("user_id"),
  expiresAt: ts("expires_at").notNull(),
});

// Overlap exclusion constraint lives in a custom migration (drizzle can't express EXCLUDE).
export const reservations = pgTable(
  "reservations",
  {
    id: id(),
    userId: userRef("user_id"),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    note: text("note").notNull().default(""),
  },
  (t) => [check("reservations_range", sql`${t.endsAt} > ${t.startsAt}`)],
);

export const parkingSpots = pgTable("parking_spots", {
  id: id(),
  userId: userRef("user_id"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  accuracyM: integer("accuracy_m"),
  note: text("note").notNull().default(""),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const recurringCosts = pgTable(
  "recurring_costs",
  {
    id: id(),
    name: text("name").notNull(),
    amountCents: integer("amount_cents").notNull(),
    interval: text("interval").notNull(),
    paidBy: userRef("paid_by"),
    activeFrom: date("active_from", { mode: "string" }).notNull(),
    activeTo: date("active_to", { mode: "string" }),
  },
  (t) => [check("recurring_interval", sql`${t.interval} in ('month','quarter','year')`)],
);

export const expenses = pgTable("expenses", {
  id: id(),
  name: text("name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  paidBy: userRef("paid_by"),
  spentOn: date("spent_on", { mode: "string" }).notNull(),
});

export const settlements = pgTable(
  "settlements",
  {
    id: id(),
    kind: text("kind").notNull(),
    period: text("period"), // "YYYY-MM" for monthly, null for fuel
    transfers: jsonb("transfers").$type<Transfer[]>().notNull(),
    settledAt: ts("settled_at").notNull().defaultNow(),
    settledBy: userRef("settled_by"),
  },
  (t) => [check("settlements_kind", sql`${t.kind} in ('monthly','fuel')`)],
);

export const odometerReadings = pgTable("odometer_readings", {
  id: id(),
  userId: userRef("user_id"),
  km: integer("km").notNull(),
  recordedAt: ts("recorded_at").notNull().defaultNow(),
  settlementId: uuid("settlement_id").references(() => settlements.id),
});

export const fuelPurchases = pgTable("fuel_purchases", {
  id: id(),
  paidBy: userRef("paid_by"),
  amountCents: integer("amount_cents").notNull(),
  liters: numeric("liters", { precision: 6, scale: 2 }),
  boughtAt: ts("bought_at").notNull().defaultNow(),
  settlementId: uuid("settlement_id").references(() => settlements.id),
});
