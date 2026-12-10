import type { Transfer } from "@shotgun/shared";
import { ApiError, api } from "./api";
import { dropItem, type Kind, loadOutbox, net, putItem } from "./outbox.svelte";
import type { User } from "./types";

class AppState {
  me = $state<User | null>(null);
  users = $state<User[]>([]);
  toast = $state("");
  #timer: ReturnType<typeof setTimeout> | undefined;

  async load() {
    [this.me, this.users] = await Promise.all([api.get<User>("/me"), api.get<User[]>("/users")]);
  }
  /**
   * Send now; if the server is unreachable, queue it in IndexedDB and sync later.
   * Server-side rejections (validation, ordering) still throw so forms can show them.
   */
  async send(kind: Kind, path: string, body: Record<string, unknown>, label: string) {
    const at = new Date().toISOString();
    const stamped = {
      ...body,
      id: crypto.randomUUID(),
      [kind === "parking" ? "createdAt" : "recordedAt"]: at,
    };
    try {
      await api.post(path, stamped);
      return "sent" as const;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 0)) throw e;
      await putItem({ id: stamped.id, kind, path, body: stamped, label, at });
      return "queued" as const;
    }
  }
  #flushing = false;
  /** Replay the queue in order. Stops when offline; marks items the server rejects. */
  async flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      await loadOutbox();
      let synced = 0;
      for (const it of net.items) {
        if (it.error) continue;
        try {
          await api.post(it.path, it.body);
          await dropItem(it.id);
          synced++;
        } catch (e) {
          if (e instanceof ApiError && e.status === 0) break;
          await putItem({ ...it, error: (e as Error).message });
        }
      }
      if (synced) this.say(`Synced ${synced} change${synced > 1 ? "s" : ""}`);
    } finally {
      this.#flushing = false;
    }
  }
  user(id: string) {
    return this.users.find((u) => u.id === id);
  }
  name(id: string) {
    return id === this.me?.id ? "You" : (this.user(id)?.name ?? "Someone");
  }
  say(msg: string) {
    this.toast = msg;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.toast = "";
    }, 3500);
  }
  /** Plain-words balance from my point of view; handles several people. */
  owes(transfers: Transfer[], money: (c: number) => string): string {
    const me = this.me?.id;
    const list = (xs: string[]) => new Intl.ListFormat(navigator.language).format(xs);
    const owe = transfers
      .filter((t) => t.from === me)
      .map((t) => `${this.user(t.to)?.name} ${money(t.amountCents)}`);
    const owed = transfers
      .filter((t) => t.to === me)
      .map((t) => `${this.user(t.from)?.name} ${money(t.amountCents)}`);
    if (!owe.length && !owed.length) return "All square";
    return [owe.length ? `You owe ${list(owe)}` : "", owed.length ? `owed by ${list(owed)}` : ""]
      .filter(Boolean)
      .join(", ");
  }
}

export const app = new AppState();

export function route() {
  let path = $state(location.hash.slice(1) || "/");
  window.addEventListener("hashchange", () => {
    path = location.hash.slice(1) || "/";
  });
  return {
    get path() {
      return path;
    },
  };
}
