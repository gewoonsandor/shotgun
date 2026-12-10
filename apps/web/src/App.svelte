<script lang="ts">
  
  import { app, route } from "./lib/app.svelte";
  import Icon from "./lib/Icon.svelte";
  import { net } from "./lib/outbox.svelte";
  import SyncBar from "./lib/SyncBar.svelte";
  import Calendar from "./screens/Calendar.svelte";
  import Costs from "./screens/Costs.svelte";
  import Home from "./screens/Home.svelte";
  import MapScreen from "./screens/MapScreen.svelte";
  import Settings from "./screens/Settings.svelte";

  const r = route();
  const path = $derived(r.path);
  let ready = $state(false);
  let failed = $state("");

  app
    .load()
    .then(() => {
      ready = true;
      app.flush();
    })
    .catch((e) => (failed = e.message));

  window.addEventListener("online", async () => {
    await app.flush();
    if (net.staleAt) location.reload(); // screens were showing cached data
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") app.flush();
  });

  const tabs = [
    { href: "#/", label: "Home", icon: "home", active: (p: string) => p === "/" },
    { href: "#/calendar", label: "Calendar", icon: "calendar", active: (p: string) => p.startsWith("/calendar") },
    { href: "#/map", label: "Map", icon: "pin", active: (p: string) => p.startsWith("/map") },
    { href: "#/costs/monthly", label: "Costs", icon: "wallet", active: (p: string) => p.startsWith("/costs") },
  ] as const;
</script>

{#if failed}
  <main class="screen"><h1>Can't reach the server</h1><p class="muted">{failed}</p></main>
{:else if ready}
  <SyncBar />
  {#key path.startsWith("/costs") ? "/costs" : path}
    {#if path.startsWith("/calendar")}
      <Calendar />
    {:else if path.startsWith("/map")}
      <MapScreen />
    {:else if path.startsWith("/costs")}
      <Costs tab={path.endsWith("/fuel") ? "fuel" : "monthly"} />
    {:else if path.startsWith("/settings")}
      <Settings />
    {:else}
      <Home />
    {/if}
  {/key}
  <nav class="tabs" aria-label="Main">
    {#each tabs as t}
      <a href={t.href} aria-current={t.active(path) ? "page" : undefined}><Icon name={t.icon} />{t.label}</a>
    {/each}
  </nav>
  {#if app.toast}<div class="toast" role="status">{app.toast}</div>{/if}
{/if}
