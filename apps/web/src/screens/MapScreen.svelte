<script lang="ts">
  import L from "leaflet";
  import { onMount } from "svelte";
  import { api } from "../lib/api";
  import { app } from "../lib/app.svelte";
  import { ago } from "../lib/format";
  import Icon from "../lib/Icon.svelte";
  import type { Spot } from "../lib/types";

  let el: HTMLDivElement;
  let map: L.Map;
  let marker: L.Marker | undefined;
  let spot = $state<Spot | null>(null);
  let placing = $state(false);
  let locating = $state(false);
  let note = $state("");
  let accuracy = $state<number | null>(null);
  let hint = $state("");
  let busy = $state(false);

  const pin = (color: string, ghost = false) =>
    L.divIcon({
      className: "pin-wrap",
      iconSize: [36, 44],
      iconAnchor: [18, 42],
      html: `<span class="pin${ghost ? " ghost" : ""}" style="--c:${color}"><svg viewBox="0 0 24 24" width="36" height="44"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z" style="fill:var(--c);stroke:var(--paper);stroke-width:1.5"/><circle cx="12" cy="10" r="2.6" style="fill:var(--paper)"/></svg></span>`,
    });

  function showSpot(s: Spot) {
    marker?.remove();
    marker = L.marker([s.lat, s.lng], { icon: pin(app.user(s.userId)?.color ?? "#2f6fed"), keyboard: false }).addTo(map);
    map.setView([s.lat, s.lng], 16);
  }

  onMount(() => {
    map = L.map(el, { zoomControl: false, attributionControl: true }).setView([52.1, 5.3], 7);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (placing) place(e.latlng);
    });
    api.get<Spot | null>("/parking/current").then((s) => {
      spot = s;
      if (s) showSpot(s);
    });
    return () => map.remove();
  });

  function place(ll: L.LatLng) {
    marker?.remove();
    marker = L.marker(ll, { icon: pin(app.me?.color ?? "#2f6fed", true), draggable: true }).addTo(map);
    marker.on("dragend", () => {
      accuracy = null;
    });
  }

  function startPlacing() {
    placing = true;
    note = "";
    accuracy = null;
    hint = "";
    locating = true;
    const fallback = (msg: string) => {
      hint = msg;
      locating = false;
      place(map.getCenter());
    };
    if (!navigator.geolocation) return fallback("No location available. Tap the map to place the pin.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        locating = false;
        accuracy = Math.round(p.coords.accuracy);
        const ll = L.latLng(p.coords.latitude, p.coords.longitude);
        place(ll);
        map.setView(ll, 17);
        if (accuracy > 50) hint = `Location is rough (±${accuracy} m). Drag the pin to the exact spot.`;
      },
      () => fallback("Couldn't get your location. Tap the map to place the pin."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function cancel() {
    placing = false;
    marker?.remove();
    marker = undefined;
    if (spot) showSpot(spot);
  }

  async function save() {
    if (!marker) return;
    busy = true;
    const { lat, lng } = marker.getLatLng();
    try {
      const queued = (await app.send("parking", "/parking", { lat, lng, accuracyM: accuracy, note }, "parking spot")) === "queued";
      spot = { id: "", userId: app.me?.id ?? "", lat, lng, accuracyM: accuracy, note, createdAt: new Date().toISOString() };
      placing = false;
      showSpot(spot);
      app.say(queued ? "Saved on this phone, will sync when online" : "Parking spot saved");
    } catch (e) {
      hint = (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<main class="screen">
  <h1>Where's the car</h1>
  <div class="map" bind:this={el} role="application" aria-label="Map of the car's parking spot"></div>

  {#if placing}
    <section class="stack">
      <p class="lede">{locating ? "Finding you…" : "Drag the pin to the car"}</p>
      {#if hint}<p class="muted" role="status">{hint}</p>{/if}
      <label class="field"><span>Note <span class="hint">(optional)</span></span><input type="text" bind:value={note} maxlength="200" placeholder="Level 2, spot 41" /></label>
      <div class="actions">
        <button class="btn" onclick={cancel}>Cancel</button>
        <button class="btn primary" onclick={save} disabled={busy || locating}><Icon name="check" size={18} />Save spot</button>
      </div>
    </section>
  {:else}
    <section class="stack">
      {#if spot}
        <p class="lede">
          Parked {ago(spot.createdAt)} by {app.user(spot.userId)?.name}{spot.note ? ` · ${spot.note}` : ""}
        </p>
      {:else}
        <p class="lede">Nobody has marked the car yet.</p>
      {/if}
      <div class="actions">
        <button class="btn primary" onclick={startPlacing}><Icon name="pin" size={18} />I parked here</button>
        {#if spot}
          <a class="btn" target="_blank" rel="noopener" href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`}><Icon name="navigate" size={18} />Navigate</a>
        {/if}
      </div>
    </section>
  {/if}
</main>

<style>
  .map {
    height: min(52dvh, 460px);
    border-radius: var(--radius);
    border: 1px solid var(--line);
    overflow: hidden;
    z-index: 0;
  }
  :global(.pin-wrap) {
    background: none;
    border: 0;
  }
  :global(.pin.ghost svg) {
    opacity: 0.85;
    filter: drop-shadow(0 6px 4px oklch(0% 0 0 / 0.3));
  }
  :global(.pin svg) {
    filter: drop-shadow(0 3px 3px oklch(0% 0 0 / 0.25));
  }
  @media (prefers-color-scheme: dark) {
    .map :global(.leaflet-tile-pane) {
      filter: brightness(0.75) contrast(1.05) saturate(0.8);
    }
  }
</style>
