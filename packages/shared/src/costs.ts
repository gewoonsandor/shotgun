// Pure money math. Money = integer cents, distance = integer km. No floats stored.

export type Interval = "month" | "quarter" | "year";

export interface RecurringCost {
  amountCents: number;
  interval: Interval;
  paidBy: string;
  activeFrom: string; // YYYY-MM-DD
  activeTo?: string | null;
}

export interface Expense {
  amountCents: number;
  paidBy: string;
  spentOn: string; // YYYY-MM-DD
}

export interface Transfer {
  from: string;
  to: string;
  amountCents: number;
}

export interface Balance {
  userId: string;
  paidCents: number;
  shareCents: number; // what the user owes / should bear
  balanceCents: number; // paid - share; positive = is owed money
}

const DIVISOR: Record<Interval, number> = { month: 1, quarter: 3, year: 12 };

export function monthlyAmount(c: Pick<RecurringCost, "amountCents" | "interval">): number {
  return Math.round(c.amountCents / DIVISOR[c.interval]);
}

/** Split `total` over `weights` so the parts sum exactly to `total` (largest remainder). */
export function splitProportional(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let rest = total - parts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((e, i) => ({ i, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    parts[i] = (parts[i] ?? 0) + 1;
    rest--;
  }
  return parts;
}

/** Greedy debtor -> creditor matching. N people => at most N-1 transfers. */
export function transfersFor(balances: Balance[]): Transfer[] {
  const debtors = balances
    .filter((b) => b.balanceCents < 0)
    .map((b) => ({ id: b.userId, amt: -b.balanceCents }));
  const creditors = balances
    .filter((b) => b.balanceCents > 0)
    .map((b) => ({ id: b.userId, amt: b.balanceCents }));
  const out: Transfer[] = [];
  for (const d of debtors) {
    for (const c of creditors) {
      if (d.amt === 0) break;
      const amt = Math.min(d.amt, c.amt);
      if (amt === 0) continue;
      out.push({ from: d.id, to: c.id, amountCents: amt });
      d.amt -= amt;
      c.amt -= amt;
    }
  }
  return out;
}

function balancesFrom(userIds: string[], paid: Map<string, number>, shares: number[]): Balance[] {
  return userIds.map((userId, i) => {
    const paidCents = paid.get(userId) ?? 0;
    const shareCents = shares[i] ?? 0;
    return { userId, paidCents, shareCents, balanceCents: paidCents - shareCents };
  });
}

export interface MonthlySummary {
  month: string;
  totalCents: number;
  recurringCents: number;
  oneOffCents: number;
  balances: Balance[];
  transfers: Transfer[];
}

/** month = "YYYY-MM". Equal split between userIds. */
export function monthlySummary(input: {
  month: string;
  userIds: string[];
  recurring: RecurringCost[];
  expenses: Expense[];
}): MonthlySummary {
  const { month } = input;
  const first = `${month}-01`;
  const last = `${month}-31`; // string compare only; every month <= "-31"
  const paid = new Map<string, number>();
  const add = (id: string, n: number) => paid.set(id, (paid.get(id) ?? 0) + n);

  let recurringCents = 0;
  for (const r of input.recurring) {
    if (r.activeFrom > last || (r.activeTo && r.activeTo < first)) continue;
    const m = monthlyAmount(r);
    recurringCents += m;
    add(r.paidBy, m);
  }
  let oneOffCents = 0;
  for (const e of input.expenses) {
    if (!e.spentOn.startsWith(month)) continue;
    oneOffCents += e.amountCents;
    add(e.paidBy, e.amountCents);
  }
  // Anyone who paid took part that month, even if they joined later than the others.
  const userIds = [...new Set([...input.userIds, ...paid.keys()])];
  const totalCents = recurringCents + oneOffCents;
  const shares = splitProportional(
    totalCents,
    userIds.map(() => 1),
  );
  const balances = balancesFrom(userIds, paid, shares);
  return {
    month,
    totalCents,
    recurringCents,
    oneOffCents,
    balances,
    transfers: transfersFor(balances),
  };
}

export interface Reading {
  userId: string;
  km: number;
}
export interface FuelPurchase {
  paidBy: string;
  amountCents: number;
}

export interface FuelSummary {
  startKm: number | null;
  endKm: number | null;
  totalKm: number;
  totalCents: number;
  /** cents per km, null when no km driven yet. Display only. */
  centsPerKm: number | null;
  kmByUser: Record<string, number>;
  balances: Balance[];
  transfers: Transfer[];
}

/**
 * Open fuel period. `readings` are unsettled readings (any order); `baselineKm` is the
 * closing km of the last settlement, or null for the very first period (then the lowest
 * reading is the baseline and is not attributed to anyone).
 */
export function fuelSummary(input: {
  userIds: string[];
  baselineKm: number | null;
  readings: Reading[];
  purchases: FuelPurchase[];
}): FuelSummary {
  const sorted = [...input.readings].sort((a, b) => a.km - b.km);
  let prev = input.baselineKm;
  const kmByUser: Record<string, number> = Object.fromEntries(input.userIds.map((u) => [u, 0]));
  let startKm = prev;
  for (const r of sorted) {
    if (prev === null) {
      prev = r.km;
      startKm = r.km;
      continue;
    }
    kmByUser[r.userId] = (kmByUser[r.userId] ?? 0) + (r.km - prev);
    prev = r.km;
  }
  const totalKm = Object.values(kmByUser).reduce((a, b) => a + b, 0);
  const paid = new Map<string, number>();
  let totalCents = 0;
  for (const p of input.purchases) {
    paid.set(p.paidBy, (paid.get(p.paidBy) ?? 0) + p.amountCents);
    totalCents += p.amountCents;
  }
  const shares = splitProportional(
    totalCents,
    input.userIds.map((u) => kmByUser[u] ?? 0),
  );
  const balances = balancesFrom(input.userIds, paid, shares);
  return {
    startKm,
    endKm: prev,
    totalKm,
    totalCents,
    centsPerKm: totalKm > 0 ? totalCents / totalKm : null,
    kmByUser,
    balances,
    transfers: transfersFor(balances),
  };
}
