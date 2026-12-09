<script lang="ts">
  import { monthlyAmount } from "@shotgun/shared";
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { money, toCents, ymd } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import Sheet from "../lib/Sheet.svelte";
  import type { Recurring } from "../lib/types";

  let items = $state<Recurring[]>([]);
  const load = async () => (items = await api.get<Recurring[]>("/costs/recurring"));
  load();

  let open = $state(false);
  let name = $state("");
  let amount = $state("");
  let interval = $state<"month" | "quarter" | "year">("month");
  let from = $state(ymd(new Date()));
  let error = $state("");

  async function add(e: SubmitEvent) {
    e.preventDefault();
    const amountCents = toCents(amount);
    if (!amountCents) {
      error = "Enter an amount above zero";
      return;
    }
    try {
      await api.post("/costs/recurring", { name, amountCents, interval, activeFrom: from });
      open = false;
      [name, amount, error] = ["", "", ""];
      await load();
    } catch (err) {
      error = (err as Error).message;
    }
  }
  async function remove(id: string) {
    await api.del(`/costs/recurring/${id}`);
    await load();
  }
  async function logout() {
    await api.post("/auth/logout");
    location.href = "/";
  }
</script>

<main class="screen">
  <div class="head">
    <h1>Settings</h1>
    <a class="btn ghost" href="#/">Done</a>
  </div>

  <section class="section">
    <header><h2>You</h2></header>
    <ul class="list">
      <li>
        <i class="dot" style:--c={app.me?.color}></i>
        <div class="grow"><strong>{app.me?.name}</strong></div>
        <button class="btn" onclick={logout}><Icon name="logout" size={18} />Sign out</button>
      </li>
    </ul>
  </section>

  <section class="section">
    <header><h2>Fixed costs</h2><button class="btn" onclick={() => (open = true)}><Icon name="plus" size={18} />Add</button></header>
    {#if items.length}
      <ul class="list">
        {#each items as r (r.id)}
          <li>
            <div class="grow">{r.name}<div class="sub">{money(r.amountCents)} per {r.interval} · {money(monthlyAmount(r))} a month · paid by {app.name(r.paidBy)}</div></div>
            <button class="btn ghost icon" aria-label={`Delete ${r.name}`} onclick={() => remove(r.id)}><Icon name="trash" size={18} /></button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Insurance, road tax, parking permit. Whoever adds a cost is the one paying it.</p>
    {/if}
  </section>
</main>

<Sheet bind:open title="Add fixed cost">
  <form class="stack" onsubmit={add}>
    <label class="field"><span>Name</span><input bind:value={name} required maxlength="80" placeholder="Insurance" /></label>
    <div class="pair">
      <label class="field"><span>Amount (€)</span><input bind:value={amount} required inputmode="decimal" placeholder="0,00" /></label>
      <label class="field">
        <span>Paid every</span>
        <select bind:value={interval}>
          <option value="month">month</option>
          <option value="quarter">quarter</option>
          <option value="year">year</option>
        </select>
      </label>
    </div>
    <label class="field"><span>Starting</span><input type="date" bind:value={from} required /></label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn primary">Add cost</button>
  </form>
</Sheet>
