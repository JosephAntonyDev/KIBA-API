import type { Competition } from "../events/model";
import { standings, playoff } from "./domain";
export function tournament(e: Competition) {
  const league =
    e.format === "cup" ? null : standings(e.players, e.results, e.plan);
  const ranked = league?.rows.map((r) => r.name) ?? [];
  const seeds = ranked.slice(0, e.qualifiers);
  const seeded = seeds
    .slice(0, seeds.length / 2)
    .flatMap((n, i) => [n, seeds[seeds.length - 1 - i]]);
  const bracket = playoff(
    !league ? e.players : league.done && e.format === "mixed" ? seeded : [],
    e.results,
    e.prizes.length,
  );
  const podium =
    e.format === "league" && league?.done
      ? ranked.slice(0, e.prizes.length)
      : e.format === "mixed" &&
          e.prizes.length === 3 &&
          bracket.podium.length === 2
        ? [...bracket.podium, ranked[2]]
        : bracket.podium;
  return { league, rounds: bracket.rounds, podium };
}
export function record(e: Competition, id: string, name: string): Competition {
  const updated = { ...e, results: { ...e.results, [id]: name } };
  const awards = tournament(updated).podium.map((name, i) => ({
    name,
    prize: e.prizes[i] || "",
    at: Date.now(),
  }));
  return { ...updated, awards };
}
