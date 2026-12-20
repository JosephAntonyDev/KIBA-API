import type { Competition } from "../events/model";
export type RandomSource = () => number;
export function eligible(e: Competition) {
  return e.players.filter((name) => !e.awards.some((a) => a.name === name));
}
export function draw(e: Competition, random: RandomSource) {
  const pool = eligible(e);
  const prize = e.prizes[e.awards.length];
  if (!pool.length || prize === undefined) throw Error("Sorteo completo");
  const range = 2 ** 32;
  const limit = range - (range % pool.length);
  let value = random();
  while (value >= limit) value = random();
  const index = value % pool.length;
  const award = { name: pool[index], prize, at: Date.now() };
  return { index, event: { ...e, awards: [...e.awards, award] } };
}
