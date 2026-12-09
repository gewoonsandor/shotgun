<script lang="ts">
  import type { ReservationInput } from "@shotgun/shared";
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { dayLong, monthLabel, shiftMonth, time, toLocalInput, ym, ymd } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import Sheet from "../lib/Sheet.svelte";
  import type { Reservation } from "../lib/types";

  let month = $state(ym(new Date()));
  let selected = $state(new Date());
  let items = $state<Reservation[]>([]);
  let loading = $state(true);

  // Monday-first 6-week grid
  const cells = $derived.by(() => {
    const first = new Date(`${month}-01T00:00:00`);
    const start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  });
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(navigator.language, { weekday: "narrow" }).format(new Date(2024, 0, 1 + i)),
  );

  const on = (d: Date) => {
    const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
    return items.filter((r) => new Date(r.startsAt) < b && new Date(r.endsAt) > a);
  };
  const todays = $derived(on(selected));

  async function load() {
    loading = true;
    const from = cells[0] as Date;
    const to = new Date((cells[41] as Date).getTime() + 864e5);
    items = await api.get<Reservation[]>(`/reservations?from=${from.toISOString()}&to=${to.toISOString()}`);
    loading = false;
  }
  $effect(() => {
    month;
    load();
  });

  // sheet
  let open = $state(false);
  let editing = $state<Reservation | null>(null);
  let start = $state("");
  let end = $state("");
  let note = $state("");
  let error = $state("");
  let busy = $state(false);

  function openNew() {
    editing = null;
    const s = new Date(selected);
    s.setHours(9, 0, 0, 0);
    const e = new Date(s);
    e.setHours(18);
    [start, end, note, error] = [toLocalInput(s), toLocalInput(e), "", ""];
    open = true;
  }
  function openEdit(r: Reservation) {
    editing = r;
    [start, end, note, error] = [toLocalInput(new Date(r.startsAt)), toLocalInput(new Date(r.endsAt)), r.note, ""];
    open = true;
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = "";
    const body: ReservationInput = {
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
      note,
    };
    try {
      if (editing) await api.patch(`/reservations/${editing.id}`, body);
      else await api.post("/reservations", body);
      open = false;
      app.say(editing ? "Reservation updated" : "Car reserved");
      await load();
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }
  async function remove() {
    if (!editing) return;
    await api.del(`/reservations/${editing.id}`);
    open = false;
    app.say("Reservation removed");
    await load();
  }
  const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
</script>

<main class="screen">
  <div class="head">
    <h1>{monthLabel(month)}</h1>
    <div class="nav">
      <button class="btn ghost icon" aria-label="Previous month" onclick={() => (month = shiftMonth(month, -1))}><Icon name="left" /></button>
      <button class="btn ghost icon" aria-label="Next month" onclick={() => (month = shiftMonth(month, 1))}><Icon name="right" /></button>
    </div>
  </div>

  <div class="grid" role="grid" aria-label="Reservations" aria-busy={loading}>
    {#each weekdays as w}<span class="wd" aria-hidden="true">{w}</span>{/each}
    {#each cells as d}
      {@const rs = on(d)}
      <button
        class="cell"
        class:out={ym(d) !== month}
        class:today={sameDay(d, new Date())}
        aria-pressed={sameDay(d, selected)}
        aria-label={`${dayLong(d)}${rs.length ? `, ${rs.length} reservation${rs.length > 1 ? "s" : ""}` : ""}`}
        onclick={() => (selected = d)}
      >
        <span class="d">{d.getDate()}</span>
        <span class="dots">
          {#each [...new Set(rs.map((r) => r.userId))] as uid}<i class="dot" style:--c={app.user(uid)?.color}></i>{/each}
        </span>
      </button>
    {/each}
  </div>

  <section class="section">
    <header>
      <h2>{dayLong(selected)}</h2>
      <button class="btn primary" onclick={openNew}><Icon name="plus" size={18} />Reserve</button>
    </header>
    {#if todays.length}
      <ul class="list">
        {#each todays as r (r.id)}
          <li>
            <i class="dot" style:--c={app.user(r.userId)?.color}></i>
            <div class="grow">
              <strong>{app.name(r.userId)}</strong>
              <div class="sub">{time(r.startsAt)} – {time(r.endsAt)}{r.note ? ` · ${r.note}` : ""}</div>
            </div>
            {#if r.userId === app.me?.id}
              <button class="btn ghost" onclick={() => openEdit(r)}>Edit</button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">The car is free all day.</p>
    {/if}
  </section>
</main>

<Sheet bind:open title={editing ? "Edit reservation" : "Reserve the car"}>
  <form class="stack" onsubmit={save}>
    <label class="field"><span>From</span><input type="datetime-local" bind:value={start} required /></label>
    <label class="field"><span>Until</span><input type="datetime-local" bind:value={end} required /></label>
    <label class="field"><span>Note <span class="hint">(optional)</span></span><input type="text" bind:value={note} maxlength="200" placeholder="Trip to Utrecht" /></label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="actions">
      {#if editing}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" size={18} />Delete</button>{/if}
      <button class="btn primary" disabled={busy}>{editing ? "Save" : "Reserve"}</button>
    </div>
  </form>
</Sheet>

<style>
  .nav {
    display: flex;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 2px;
  }
  .wd {
    text-align: center;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ink-2);
    padding-bottom: var(--s1);
  }
  .cell {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: 3px;
    min-height: 52px;
    padding: 6px 0 4px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    cursor: pointer;
    font-weight: 500;
  }
  .cell.out {
    color: var(--ink-2);
    opacity: 0.55;
  }
  .cell.today .d {
    color: var(--accent);
    font-weight: 700;
  }
  .cell[aria-pressed="true"] {
    background: var(--raised);
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .dots {
    display: flex;
    gap: 3px;
    min-height: 10px;
  }
</style>
