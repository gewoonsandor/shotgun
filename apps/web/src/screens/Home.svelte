<script lang="ts">
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { ago, km, money, when, ym } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import type { FuelResponse, MonthlyResponse, Reservation, Spot } from "../lib/types";

  let reservations = $state<Reservation[] | null>(null);
  let spot = $state<Spot | null>(null);
  let monthly = $state<MonthlyResponse | null>(null);
  let fuel = $state<FuelResponse | null>(null);

  const from = new Date().toISOString();
  const to = new Date(Date.now() + 30 * 864e5).toISOString();
  Promise.all([
    api.get<Reservation[]>(`/reservations?from=${from}&to=${to}`).then((r) => (reservations = r)),
    api.get<Spot | null>("/parking/current").then((s) => (spot = s)),
    api.get<MonthlyResponse>(`/costs/monthly?month=${ym(new Date())}`).then((m) => (monthly = m)),
    api.get<FuelResponse>("/fuel/summary").then((f) => (fuel = f)),
  ]);

  const now = Date.now();
  const current = $derived(reservations?.find((r) => new Date(r.startsAt).getTime() <= now && new Date(r.endsAt).getTime() > now));
  const next = $derived(reservations?.find((r) => new Date(r.startsAt).getTime() > now));
</script>

<main class="screen">
  <div class="head">
    <h1>Hi {app.me?.name}</h1>
    <a class="btn ghost icon" href="#/settings" aria-label="Settings"><Icon name="settings" /></a>
  </div>

  <section class="stack">
    {#if reservations}
      <p class="lede">
        {#if current}
          {app.user(current.userId)?.name} has the car until <span class="n">{when(current.endsAt)}</span>.
        {:else}
          The car is free.
        {/if}
      </p>
      {#if next}
        <p class="muted">Next: {app.user(next.userId)?.name}, {when(next.startsAt)}{next.note ? ` · ${next.note}` : ""}</p>
      {/if}
    {/if}
    <div class="actions">
      <a class="btn primary" href="#/calendar"><Icon name="calendar" size={18} />Reserve</a>
      <a class="btn" href="#/map"><Icon name="pin" size={18} />I parked here</a>
      <a class="btn" href="#/costs/fuel"><Icon name="gauge" size={18} />Log km</a>
    </div>
  </section>

  <section class="section">
    <header><h2>Parked</h2><a href="#/map">Open map</a></header>
    <p>
      {#if spot}
        {ago(spot.createdAt)} by {app.user(spot.userId)?.name}{spot.note ? ` · ${spot.note}` : ""}
      {:else}
        <span class="muted">Nobody has marked the car yet.</span>
      {/if}
    </p>
  </section>

  <section class="section">
    <header><h2>Balance</h2></header>
    <ul class="list">
      <li>
        <a class="grow" href="#/costs/monthly" style="text-decoration:none">Monthly costs<div class="sub">{monthly ? `${money(monthly.summary.totalCents)} this month` : "…"}</div></a>
        <span class="num">{monthly ? app.owes(monthly.summary.transfers, money) : ""}</span>
      </li>
      <li>
        <a class="grow" href="#/costs/fuel" style="text-decoration:none">Fuel<div class="sub">{fuel?.summary.startKm != null ? `${km(fuel.summary.totalKm)} this period` : "No readings yet"}</div></a>
        <span class="num">{fuel ? app.owes(fuel.summary.transfers, money) : ""}</span>
      </li>
    </ul>
  </section>
</main>
