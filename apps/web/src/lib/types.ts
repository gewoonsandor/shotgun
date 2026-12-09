import type { FuelSummary, Me, MonthlySummary } from "@shotgun/shared";

export type User = Me;
export interface Reservation {
  id: string;
  userId: string;
  startsAt: string;
  endsAt: string;
  note: string;
}
export interface Spot {
  id: string;
  userId: string;
  lat: number;
  lng: number;
  accuracyM: number | null;
  note: string;
  createdAt: string;
}
export interface Recurring {
  id: string;
  name: string;
  amountCents: number;
  interval: "month" | "quarter" | "year";
  paidBy: string;
  activeFrom: string;
  activeTo: string | null;
}
export interface Expense {
  id: string;
  name: string;
  amountCents: number;
  paidBy: string;
  spentOn: string;
}
export interface MonthlyResponse {
  summary: MonthlySummary;
  settledAt: string | null;
}
export interface FuelReading {
  id: string;
  userId: string;
  km: number;
  recordedAt: string;
}
export interface FuelPurchaseRow {
  id: string;
  paidBy: string;
  amountCents: number;
  liters: string | null;
  boughtAt: string;
}
export interface FuelResponse {
  summary: FuelSummary;
  readings: FuelReading[];
  purchases: FuelPurchaseRow[];
}
