<script lang="ts">
  
  import { time } from "./format";
import { dropItem, net } from "./outbox.svelte";

  const waiting = $derived(net.items.filter((i) => !i.error));
  const failed = $derived(net.items.filter((i) => i.error));
</script>

{#if !net.online || waiting.length || failed.length || net.staleAt}
  <div class="syncbar" role="status">
    {#if !net.online}
      <p>Offline{waiting.length ? `. ${waiting.length} saved on this phone, will sync when you're back online.` : ". You can still log km and mark the parking spot."}</p>
    {:else if waiting.length}
      <p>Syncing {waiting.length} change{waiting.length > 1 ? "s" : ""}…</p>
    {/if}
    {#if net.staleAt}<p class="muted">Showing data from {time(net.staleAt)}.</p>{/if}
    {#each failed as i (i.id)}
      <p class="error">
        Couldn't sync {i.label}: {i.error}
        <button class="btn ghost" onclick={() => dropItem(i.id)}>Discard</button>
      </p>
    {/each}
  </div>
{/if}

<style>
  .syncbar {
    position: sticky;
    top: 0;
    z-index: 20;
    padding: calc(var(--s2) + env(safe-area-inset-top)) var(--s4) var(--s2);
    background: var(--accent-soft);
    border-bottom: 1px solid var(--line);
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .syncbar p {
    max-width: 560px;
    margin: 0 auto;
  }
  .btn {
    min-height: 36px;
    padding: 0 var(--s2);
  }
</style>
