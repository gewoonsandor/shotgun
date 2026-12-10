// Offline outbox: only parking spots and odometer readings are queued.
// Reservations and money (fuel purchases, expenses, settling) stay online-only on purpose.
export type Kind = "parking" | "reading";
export interface Item {
  id: string; // also sent as the row id, so a retried upload is idempotent
  kind: Kind;
  path: string;
  body: Record<string, unknown>;
  label: string;
  at: string;
  error?: string; // set when the server rejected it at sync time
}

/** Reactive network/sync state shared by the api wrapper and the UI. */
export const net = $state({
  online: navigator.onLine,
  /** ISO time of cached data currently shown, when we couldn't reach the server. */
  staleAt: null as string | null,
  items: [] as Item[],
});
window.addEventListener("online", () => {
  net.online = true;
});
window.addEventListener("offline", () => {
  net.online = false;
});

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("shotgun", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("outbox", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const req = f(db.transaction("outbox", mode).objectStore("outbox"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadOutbox() {
  const all = await tx("readonly", (s) => s.getAll() as IDBRequest<Item[]>);
  net.items = all.sort((a, b) => a.at.localeCompare(b.at));
}
export async function putItem(item: Item) {
  await tx("readwrite", (s) => s.put(item));
  await loadOutbox();
}
export async function dropItem(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  await loadOutbox();
}
