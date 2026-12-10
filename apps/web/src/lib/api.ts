import { net } from "./outbox.svelte";

export class ApiError extends Error {
  constructor(
    public status: number, // 0 = could not reach the server
    message: string,
  ) {
    super(message);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "You're offline");
  }
  if (res.status === 401) {
    location.href = "/api/auth/login";
    return new Promise<T>(() => {}); // page is navigating away
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Something went wrong");
  return data as T;
}

// Last good GET per path, so read screens still show something offline.
const cacheKey = (path: string) => `shotgun:get:${path}`;

async function get<T>(path: string): Promise<T> {
  try {
    const data = await req<T>("GET", path);
    localStorage.setItem(cacheKey(path), JSON.stringify({ at: new Date().toISOString(), data }));
    return data;
  } catch (e) {
    const hit =
      e instanceof ApiError && e.status === 0 ? localStorage.getItem(cacheKey(path)) : null;
    if (!hit) throw e;
    const { at, data } = JSON.parse(hit);
    if (!net.staleAt || at < net.staleAt) net.staleAt = at;
    return data as T;
  }
}

export const api = {
  get,
  post: <T>(path: string, body?: unknown) => req<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => req<T>("PATCH", path, body),
  del: <T>(path: string) => req<T>("DELETE", path),
};
