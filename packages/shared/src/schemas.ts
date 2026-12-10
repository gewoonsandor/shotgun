import { z } from "zod";

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const cents = z.number().int().positive().max(100_000_000);

export const reservationInput = z
  .object({
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    note: z.string().max(200).default(""),
  })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), { message: "End must be after start" });
export type ReservationInput = z.infer<typeof reservationInput>;

export const parkingInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().int().min(0).max(100000).nullish(),
  // Offline queue: client-made id makes retries idempotent; time is when it really happened.
  id: z.uuid().optional(),
  createdAt: z.iso.datetime({ offset: true }).optional(),
  note: z.string().max(200).default(""),
});
export type ParkingInput = z.infer<typeof parkingInput>;

export const recurringInput = z.object({
  name: z.string().min(1).max(80),
  amountCents: cents,
  interval: z.enum(["month", "quarter", "year"]),
  activeFrom: isoDate,
  activeTo: isoDate.nullish(),
});
export type RecurringInput = z.infer<typeof recurringInput>;

export const expenseInput = z.object({
  name: z.string().min(1).max(80),
  amountCents: cents,
  spentOn: isoDate,
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export const readingInput = z.object({
  km: z.number().int().min(0).max(5_000_000),
  id: z.uuid().optional(),
  recordedAt: z.iso.datetime({ offset: true }).optional(),
});
export const fuelPurchaseInput = z.object({
  amountCents: cents,
  liters: z.number().positive().max(500).nullish(),
});
export const settleMonthInput = z.object({ month });

// API shapes shared with the web client
export interface Me {
  id: string;
  name: string;
  color: string;
}
