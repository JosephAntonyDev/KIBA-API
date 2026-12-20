export const games = [
  ["mlbb", "Mobile Legends: Bang Bang", "MOBA", "mobile legends mlbb"],
  ["ff", "Free Fire", "Battle royale", "ff"],
  ["cod", "Call of Duty", "Shooter", "cod mobile warzone"],
  ["r6", "Rainbow Six Siege", "Shooter", "r6 raimbow six"],
  ["fortnite", "Fortnite", "Battle royale", "fornite"],
  ["minecraft", "Minecraft", "Sandbox", "mc"],
  ["clash", "Clash Royale", "Estrategia", "cr"],
  ["brawl", "Brawl Stars", "Acción", "bs"],
  ["roblox", "Roblox", "Sandbox", ""],
  ["chess", "Magic Chess: Go Go", "Estrategia", "mcgg"],
  ["valorant", "Valorant", "Shooter", "valo"],
  ["rocket", "Rocket League", "Deportes", "rl"],
].map(([id, name, genre, aliases]) => ({
  id,
  name,
  genre,
  aliases,
  image: "/games/" + id + ".webp?v=2",
}));
export type Game = (typeof games)[number];
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}|[^\p{L}\d]/gu, "")
    .toLowerCase();
export function searchGames(query: string) {
  return games.filter((g) =>
    normalize([g.name, g.genre, g.aliases].join(" ")).includes(
      normalize(query),
    ),
  );
}
export function gameFor(key: string) {
  return games.find(
    (g) =>
      g.id === key ||
      g.name === key ||
      (key === "Mobile Legends" && g.id === "mlbb"),
  );
}
