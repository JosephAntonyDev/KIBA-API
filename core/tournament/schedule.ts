export type Plan = { opponents: number; target: number; minutes: number };
export function opponentCount(n: number, requested = 0) {
  const count = Math.min(requested || n - 1, n - 1);
  return n % 2 ? Math.max(2, count - (count % 2)) : count;
}
// Rotate around a fixed player. With odd rosters, pair the byes
// in reverse order so their original meeting falls outside the selected rounds.
export function schedule(n: number, requested = 0) {
  if (n < 2) return [];
  const count = opponentCount(n, requested);
  const ring = n % 2 ? n : n - 1;
  const days: number[][][] = [];
  for (let d = 0; d < count; d++) {
    const pairs = n % 2 ? [] : [[d, n - 1]];
    for (let i = 1; i <= Math.floor(ring / 2); i++) {
      pairs.push([(d + i) % ring, (d - i + ring) % ring]);
    }
    days.push(pairs);
  }
  if (n % 2)
    days.push(Array.from({ length: count / 2 }, (_, i) => [i, count - 1 - i]));
  return days;
}
