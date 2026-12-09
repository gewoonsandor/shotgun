<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";

  let { open = $bindable(false), title, children }: { open: boolean; title: string; children: Snippet } = $props();
  let dlg: HTMLDialogElement;

  $effect(() => {
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  });
</script>

<dialog bind:this={dlg} onclose={() => (open = false)} onclick={(e) => e.target === dlg && (open = false)}>
  {#if open}
    <div class="body">
      <div class="head">
        <h2>{title}</h2>
        <button class="btn ghost icon" type="button" aria-label="Close" onclick={() => (open = false)}><Icon name="x" /></button>
      </div>
      {@render children()}
    </div>
  {/if}
</dialog>

<style>
  dialog {
    border: 0;
    padding: 0;
    width: min(100%, 560px);
    max-width: 100%;
    margin: auto auto 0;
    border-radius: 22px 22px 0 0;
    background: var(--paper);
    color: var(--ink);
    max-height: 92dvh;
    box-shadow: 0 -12px 40px oklch(0% 0 0 / 0.22);
  }
  dialog[open] {
    animation: up 320ms var(--ease) both;
  }
  dialog::backdrop {
    background: oklch(10% 0.02 260 / 0.45);
  }
  @keyframes up {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  .body {
    display: grid;
    gap: var(--s4);
    padding: var(--s4) var(--s4) calc(var(--s5) + env(safe-area-inset-bottom));
  }
  @media (min-width: 600px) {
    dialog {
      margin: auto;
      border-radius: 22px;
    }
  }
</style>
