import { describe, expect, test } from "bun:test";
import { fuelSummary, monthlyAmount, monthlySummary, splitProportional } from "./costs";

const S = "sandor";
const B = "brother";
const users = [S, B];

describe("monthly", () => {
  test("worked example: brother pays all, sandor owes half", () => {
    const r = monthlySummary({
      month: "2026-12",
      userIds: users,
      recurring: [
        { amountCents: 60000, interval: "year", paidBy: B, activeFrom: "2026-01-01" },
        { amountCents: 24000, interval: "year", paidBy: B, activeFrom: "2026-01-01" },
        { amountCents: 1500, interval: "month", paidBy: B, activeFrom: "2026-01-01" },
      ],
      expenses: [],
    });
    expect(r.totalCents).toBe(8500);
    expect(r.transfers).toEqual([{ from: S, to: B, amountCents: 4250 }]);
  });

  test("odd cents are conserved and one-offs only count in their month", () => {
    const r = monthlySummary({
      month: "2026-12",
      userIds: users,
      recurring: [
        {
          amountCents: 1,
          interval: "month",
          paidBy: S,
          activeFrom: "2026-01-01",
          activeTo: "2026-11-30",
        },
      ],
      expenses: [
        { amountCents: 101, paidBy: S, spentOn: "2026-12-05" },
        { amountCents: 999, paidBy: B, spentOn: "2026-11-05" },
      ],
    });
    expect(r.totalCents).toBe(101);
    expect(r.balances.reduce((a, b) => a + b.shareCents, 0)).toBe(101);
    expect(r.balances.reduce((a, b) => a + b.balanceCents, 0)).toBe(0);
  });

  test("quarter/year round to cents; empty month is zero", () => {
    expect(monthlyAmount({ amountCents: 1000, interval: "quarter" })).toBe(333);
    expect(
      monthlySummary({ month: "2026-12", userIds: users, recurring: [], expenses: [] }).transfers,
    ).toEqual([]);
  });
});

describe("fuel", () => {
  test("worked example: 0.15/km, sandor pays brother 37.50", () => {
    const r = fuelSummary({
      userIds: users,
      baselineKm: null,
      readings: [
        { userId: B, km: 10000 },
        { userId: S, km: 10250 },
        { userId: B, km: 10400 },
        { userId: S, km: 10500 },
      ],
      purchases: [
        { paidBy: B, amountCents: 6000 },
        { paidBy: S, amountCents: 1500 },
      ],
    });
    expect(r.totalKm).toBe(500);
    expect(r.centsPerKm).toBeCloseTo(15);
    expect(r.kmByUser).toEqual({ [S]: 350, [B]: 150 });
    expect(r.transfers).toEqual([{ from: S, to: B, amountCents: 3750 }]);
  });

  test("uses baseline after settlement; single driver; km without fuel; no km", () => {
    const solo = fuelSummary({
      userIds: users,
      baselineKm: 500,
      readings: [{ userId: S, km: 600 }],
      purchases: [{ paidBy: S, amountCents: 1000 }],
    });
    expect(solo.kmByUser[S]).toBe(100);
    expect(solo.transfers).toEqual([]);
    const noFuel = fuelSummary({
      userIds: users,
      baselineKm: 0,
      readings: [{ userId: S, km: 10 }],
      purchases: [],
    });
    expect(noFuel.transfers).toEqual([]);
    const none = fuelSummary({
      userIds: users,
      baselineKm: null,
      readings: [],
      purchases: [{ paidBy: B, amountCents: 500 }],
    });
    expect(none.centsPerKm).toBeNull();
    expect(none.transfers).toEqual([]);
  });
});

test("splitProportional conserves total", () => {
  expect(splitProportional(100, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
});
