import type { Transfer } from "@shotgun/shared";
import { api } from "./api";
import type { User } from "./types";

class AppState {
  me = $state<User | null>(null);
  users = $state<User[]>([]);
  toast = $state("");
  #timer: ReturnType<typeof setTimeout> | undefined;

  async load() {
    [this.me, this.users] = await Promise.all([api.get<User>("/me"), api.get<User[]>("/users")]);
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
  /** Plain-words balance from my point of view. */
  owes(transfers: Transfer[], money: (c: number) => string): string {
    const mine = transfers.find((t) => t.from === this.me?.id || t.to === this.me?.id);
    if (!mine) return "All square";
    return mine.from === this.me?.id
      ? `You owe ${this.user(mine.to)?.name} ${money(mine.amountCents)}`
      : `${this.user(mine.from)?.name} owes you ${money(mine.amountCents)}`;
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
