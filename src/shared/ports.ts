export type Snapshot<T> = { revision: number; data: T };
export interface Repository<T extends { id: string }> {
  list(after: string): Promise<Snapshot<T>[]>;
  find(id: string): Promise<Snapshot<T> | null>;
  add(value: T): Promise<void>;
  replace(value: T, expected: number): Promise<boolean>;
  remove(id: string, expected: number): Promise<boolean>;
}
export class Problem extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409 | 422 | 503,
    message: string,
  ) {
    super(message);
  }
}
export async function load<T extends { id: string }>(
  store: Repository<T>,
  id: string,
  revision?: number,
) {
  const item = await store.find(id);
  if (!item) throw new Problem(404, "No encontrado.");
  if (revision !== undefined && item.revision !== revision) throw conflict();
  return item.data;
}
export const conflict = () =>
  new Problem(409, "El registro cambió. Actualiza la vista.");
export async function save<T extends { id: string }>(
  store: Repository<T>,
  data: T,
  revision: number,
) {
  if (!(await store.replace(data, revision))) throw conflict();
  return { revision: revision + 1, data };
}
