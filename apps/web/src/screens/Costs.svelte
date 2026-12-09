<script lang="ts">
  import FuelTab from "./FuelTab.svelte";
  import MonthlyTab from "./MonthlyTab.svelte";

  let { tab }: { tab: "monthly" | "fuel" } = $props();
</script>

<main class="screen">
  <h1>Costs</h1>
  <nav class="seg" aria-label="Cost type">
    <a href="#/costs/monthly" aria-current={tab === "monthly" ? "page" : undefined}>Monthly</a>
    <a href="#/costs/fuel" aria-current={tab === "fuel" ? "page" : undefined}>Fuel</a>
  </nav>
  {#if tab === "monthly"}<MonthlyTab />{:else}<FuelTab />{/if}
</main>
