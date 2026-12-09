<script lang="ts">
  type Name = "home" | "calendar" | "pin" | "wallet" | "plus" | "navigate" | "gauge" | "fuel" | "logout" | "trash" | "left" | "right" | "x" | "check" | "settings";
  let { name, size = 22 }: { name: Name; size?: number } = $props();
  // One authored set: 24px grid, 1.75 stroke, round caps.
  const paths: Record<Name, string> = {
    home: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5",
    calendar: "M4 6.5h16v13H4zM4 10.5h16M8 3.5v4M16 3.5v4",
    pin: "M12 21s6.5-5.7 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5.3 6.5 11 6.5 11ZM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
    wallet: "M4 7.5h14.5a1.5 1.5 0 0 1 1.5 1.5v9.5H5.5A1.5 1.5 0 0 1 4 17ZM4 7.5V6a1.5 1.5 0 0 1 1.5-1.5H17M15.5 13.5h2",
    plus: "M12 5v14M5 12h14",
    navigate: "M20 4 4 11l7 2 2 7Z",
    gauge: "M4.5 17a8.5 8.5 0 1 1 15 0M12 13l3.5-4.5M12 17v.01",
    fuel: "M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M4 20h11M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V9l-3-3M7.5 8h4",
    logout: "M10 4.5H5.5v15H10M15 8l4 4-4 4M19 12H9.5",
    trash: "M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7",
    left: "m14.5 6-6 6 6 6",
    right: "m9.5 6 6 6-6 6",
    x: "M6 6l12 12M18 6 6 18",
    check: "m5 12.5 4.5 4.5L19 7.5",
    settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={paths[name]} />
</svg>
