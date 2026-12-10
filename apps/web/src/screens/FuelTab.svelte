<script lang="ts">
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { km, money, toCents, when } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import Sheet from "../lib/Sheet.svelte";
  import type { FuelResponse } from "../lib/types";

  let data = $state<FuelResponse | null>(null);
  const load = async () => (data = await api.get<FuelResponse>("/fuel/summary"));
  load();

  const s = $derived(data?.summary);
  const perKm = (c: number) =>
    new Intl.NumberFormat(navigator.language, { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(c / 100);

  let error = $state("");
  const done = (msg: string) => async () => {
    app.say(msg);
    error = "";
    await load();
  };

  // Log km
  let kmOpen = $state(false);
  let kmValue = $state("");
  async function logKm(e: SubmitEvent) {
    e.preventDefault();
    try {
      const km = Number.parseInt(kmValue, 10);
      const r = await app.send("reading", "/fuel/readings", { km }, `odometer ${km}`);
      kmOpen = false;
      kmValue = "";
      if (r === "queued") app.say("Saved on this phone, will sync when online");
      else await done("Odometer saved")();
    } catch (err) {
      error = (err as Error).message;
    }
  }

  // Add fuel
  let fuelOpen = $state(false);
  let amount = $state("");
  let liters = $state("");
  async function addFuel(e: SubmitEvent) {
    e.preventDefault();
    const amountCents = toCents(amount);
    if (!amountCents) {
      error = "Enter an amount above zero";
      return;
    }
    const l = liters ? Number(liters.replace(",", ".")) : null;
    try {
      await api.post("/fuel/purchases", { amountCents, liters: l });
      fuelOpen = false;
      [amount, liters] = ["", ""];
      await done("Fuel added")();
    } catch (err) {
      error = (err as Error).message;
    }
  }

  let settleOpen = $state(false);
  async function settle() {
    try {
      await api.post("/fuel/settle");
      settleOpen = false;
      await done("Fuel settled")();
    } catch (err) {
      error = (err as Error).message;
    }
  }
  async function remove(path: string) {
    await api.del(path);
    await load();
  }
  const last = $derived(data?.readings[0]?.km ?? s?.startKm ?? null);
</script>

{#if data && s}
  <section class="stack">
    {#if s.startKm === null}
      <p class="lede">Log the odometer to start tracking fuel.</p>
    {:else}
      <p class="lede">{app.owes(s.transfers, money)}</p>
      <p class="muted">
        {km(s.totalKm)} driven since {km(s.startKm)}{s.centsPerKm !== null && s.totalCents > 0 ? `, ${perKm(s.centsPerKm)} per km` : ""}.
      </p>
    {/if}
    <div class="actions">
      <button class="btn primary" onclick={() => { error = ""; kmOpen = true; }}><Icon name="gauge" size={18} />Log km</button>
      <button class="btn" onclick={() => { error = ""; fuelOpen = true; }}><Icon name="fuel" size={18} />Add fuel</button>
      {#if data.readings.length || data.purchases.length}
        <button class="btn" onclick={() => { error = ""; settleOpen = true; }}><Icon name="check" size={18} />Settle</button>
      {/if}
    </div>
  </section>

  <section class="section">
    <header><h2>Driven</h2></header>
    <ul class="list">
      {#each app.users as u}
        <li>
          <i class="dot" style:--c={u.color}></i>
          <div class="grow"><strong>{u.name}</strong><div class="sub">Paid {money(s.balances.find((b) => b.userId === u.id)?.paidCents ?? 0)} for fuel</div></div>
          <span class="num">{km(s.kmByUser[u.id] ?? 0)}</span>
        </li>
      {/each}
    </ul>
  </section>

  <section class="section">
    <header><h2>Odometer</h2></header>
    {#if data.readings.length}
      <ul class="list">
        {#each data.readings as r (r.id)}
          <li>
            <i class="dot" style:--c={app.user(r.userId)?.color}></i>
            <div class="grow"><strong class="num">{km(r.km)}</strong><div class="sub">{app.name(r.userId)} · {when(r.recordedAt)}</div></div>
            {#if r.userId === app.me?.id}
              <button class="btn ghost icon" aria-label={`Delete reading ${r.km}`} onclick={() => remove(`/fuel/readings/${r.id}`)}><Icon name="trash" size={18} /></button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">No open readings.</p>
    {/if}
  </section>

  <section class="section">
    <header><h2>Fuel bought</h2></header>
    {#if data.purchases.length}
      <ul class="list">
        {#each data.purchases as p (p.id)}
          <li>
            <div class="grow"><strong class="num">{money(p.amountCents)}</strong><div class="sub">{app.name(p.paidBy)} · {when(p.boughtAt)}{p.liters ? ` · ${Number(p.liters)} L` : ""}</div></div>
            {#if p.paidBy === app.me?.id}
              <button class="btn ghost icon" aria-label="Delete fuel purchase" onclick={() => remove(`/fuel/purchases/${p.id}`)}><Icon name="trash" size={18} /></button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">No fuel bought in this period.</p>
    {/if}
  </section>
{/if}

<Sheet bind:open={kmOpen} title="Log the odometer">
  <form class="stack" onsubmit={logKm}>
    <label class="field">
      <span>Odometer (km){last !== null ? ` · last ${km(last)}` : ""}</span>
      <input bind:value={kmValue} required inputmode="numeric" pattern="[0-9]*" min={last ?? 0} placeholder={last !== null ? String(last) : "0"} />
    </label>
    <p class="muted">The km since the last reading are counted as yours.</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn primary">Save</button>
  </form>
</Sheet>

<Sheet bind:open={fuelOpen} title="Add fuel">
  <form class="stack" onsubmit={addFuel}>
    <div class="pair">
      <label class="field"><span>Paid (€)</span><input bind:value={amount} required inputmode="decimal" placeholder="0,00" /></label>
      <label class="field"><span>Litres <span class="hint">(optional)</span></span><input bind:value={liters} inputmode="decimal" placeholder="0" /></label>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn primary">Add fuel</button>
  </form>
</Sheet>

<Sheet bind:open={settleOpen} title="Settle fuel">
  {#if s}
    <div class="stack">
      <p class="lede">{app.owes(s.transfers, money)}</p>
      <p class="muted">The period closes at {s.endKm !== null ? km(s.endKm) : "the current reading"}. The next one starts there.</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button class="btn primary" onclick={settle}>Mark as settled</button>
    </div>
  {/if}
</Sheet>
