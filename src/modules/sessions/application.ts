import { Problem } from "../../shared/ports";
export interface Sessions {
  issue(digest: string, owner: string, expires: number): Promise<void>;
  lookup(digest: string, now: number): Promise<string | null>;
}
async function digest(value: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function start(store: Sessions) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expires = Date.now() + 30 * 86400000;
  await store.issue(await digest(token), crypto.randomUUID(), expires);
  return { token, expires };
}
export async function identify(store: Sessions, token?: string) {
  const owner =
    token?.length === 72 &&
    (await store.lookup(await digest(token), Date.now()));
  if (!owner) throw new Problem(401, "Sesión inválida o vencida.");
  return owner;
}
