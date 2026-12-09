<script lang="ts">
  import { monthlyAmount } from "@shotgun/shared";
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { money, monthLabel, shiftMonth, toCents, when, ym, ymd } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import Sheet from "../lib/Sheet.svelte";
  import type { Expense, MonthlyResponse, Recurring } from "../lib/types";

  let month = $state(ym(new Date()));
  let data = $state<MonthlyResponse | null>(null);
  let recurring = $state<Recurring[]>([]);
  let expenses = $state<Expense[]>([]);

  async function load() {
    [data, recurring, expenses] = await Promise.all([
      api.get<MonthlyResponse>(`/costs/monthly?month=${month}`),
      api.get<Recurring[]>("/costs/recurring"),
      api.get<Expense[]>(`/costs/expenses?month=${month}`),
    ]);
  }
  $effect(() => {
    month;
    load();
  });

  const active = $derived(
    recurring.filter((r) => r.activeFrom <= `${month}-31` && (!r.activeTo || r.activeTo >= `${month}-01`)),
  );
  const perPerson = (id: string) => data?.summary.balances.find((b) => b.userId === id);

  let addOpen = $state(false);
  let name = $state("");
  let amount = $state("");
  let spentOn = $state(ymd(new Date()));
  let error = $state("");
  async function add(e: SubmitEvent) {
    e.preventDefault();
    const amountCents = toCents(amount);
    if (!amountCents) {
      error = "Enter an amount above zero";
      return;
    }
    try {
      await api.post("/costs/expenses", { name, amountCents, spentOn });
      addOpen = false;
      [name, amount, error] = ["", "", ""];
      app.say("Expense added");
      await load();
    } catch (err) {
      error = (err as Error).message;
    }
  }
  async function removeExpense(id: string) {
    await api.del(`/costs/expenses/${id}`);
    await load();
  }

  let settleOpen = $state(false);
  async function settle() {
    try {
      await api.post("/costs/monthly/settle", { month });
      settleOpen = false;
      app.say(`${monthLabel(month)} settled`);
      await load();
    } catch (err) {
      error = (err as Error).message;
    }
  }
  const sentence = $derived(data ? app.owes(data.summary.transfers, money) : "");
</script>

<div class="head">
  <h2>{monthLabel(month)}</h2>
  <div>
    <button class="btn ghost icon" aria-label="Previous month" onclick={() => (month = shiftMonth(month, -1))}><Icon name="left" /></button>
    <button class="btn ghost icon" aria-label="Next month" onclick={() => (month = shiftMonth(month, 1))}><Icon name="right" /></button>
  </div>
</div>

{#if data}
  <section class="stack">
    <p class="lede">{sentence}</p>
    <p class="muted">
      {money(data.summary.totalCents)} in total, split equally.
      {#if data.settledAt}<span style:color="var(--ok)">Settled {when(data.settledAt)}.</span>{/if}
    </p>
    <div class="actions">
      <button class="btn" onclick={() => (addOpen = true)}><Icon name="plus" size={18} />Add expense</button>
      {#if !data.settledAt && data.summary.totalCents > 0}
        <button class="btn primary" onclick={() => (settleOpen = true)}><Icon name="check" size={18} />Settle month</button>
      {/if}
    </div>
  </section>

  <section class="section">
    <header><h2>Who paid</h2></header>
    <ul class="list">
      {#each app.users as u}
        {@const b = perPerson(u.id)}
        <li>
          <i class="dot" style:--c={u.color}></i>
          <div class="grow"><strong>{u.name}</strong><div class="sub">Share {money(b?.shareCents ?? 0)}</div></div>
          <span class="num">{money(b?.paidCents ?? 0)}</span>
        </li>
      {/each}
    </ul>
  </section>

  <section class="section">
    <header><h2>Fixed costs</h2><a href="#/settings">Manage</a></header>
    {#if active.length}
      <ul class="list">
        {#each active as r (r.id)}
          <li>
            <div class="grow">{r.name}<div class="sub">{money(r.amountCents)} per {r.interval}, paid by {app.name(r.paidBy)}</div></div>
            <span class="num">{money(monthlyAmount(r))}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">No fixed costs yet. Add insurance, tax or a parking permit in Manage.</p>
    {/if}
  </section>

  <section class="section">
    <header><h2>One-off expenses</h2></header>
    {#if expenses.length}
      <ul class="list">
        {#each expenses as x (x.id)}
          <li>
            <div class="grow">{x.name}<div class="sub">{app.name(x.paidBy)} · {x.spentOn}</div></div>
            <span class="num">{money(x.amountCents)}</span>
            {#if x.paidBy === app.me?.id && !data.settledAt}
              <button class="btn ghost icon" aria-label={`Delete ${x.name}`} onclick={() => removeExpense(x.id)}><Icon name="trash" size={18} /></button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Nothing this month.</p>
    {/if}
  </section>
{/if}

<Sheet bind:open={addOpen} title="Add expense">
  <form class="stack" onsubmit={add}>
    <label class="field"><span>What</span><input bind:value={name} required maxlength="80" placeholder="New tyres" /></label>
    <div class="pair">
      <label class="field"><span>Amount (€)</span><input bind:value={amount} required inputmode="decimal" placeholder="0,00" /></label>
      <label class="field"><span>Date</span><input type="date" bind:value={spentOn} required /></label>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn primary">Add expense</button>
  </form>
</Sheet>

<Sheet bind:open={settleOpen} title={`Settle ${monthLabel(month)}`}>
  <div class="stack">
    <p class="lede">{sentence}</p>
    <p class="muted">This marks the month as paid. Do it once the money has moved.</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn primary" onclick={settle}>Mark as settled</button>
  </div>
</Sheet>
