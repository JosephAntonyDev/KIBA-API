export const formats = {
  cup: "Eliminación directa",
  league: "Liga",
  mixed: "Liga + eliminatorias",
  wheel: "Ruleta",
};
export type Format = keyof typeof formats;
export type Award = { name: string; prize: string; at: number };
export type Competition = {
  id: string;
  owned?: boolean;
  visibility?: "public" | "private";
  clan?: string;
  clanId?: string;
  title: string;
  game: string;
  cover: string;
  format: Format;
  players: string[];
  prizes: string[];
  qualifiers: number;
  plan?: import("../tournament/schedule").Plan;
  results: Record<string, string>;
  awards: Award[];
};
