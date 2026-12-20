import type { Competition } from "../../../core/events/model";
import { gameFor, games, type Game } from "../../../core/games/library";

type Status = "Pendiente" | "En curso" | "Finalizado";
type Filter = {
  type: "todos" | "torneos" | "sorteos";
  before: number;
  q: string;
  clan?: string;
  game?: string;
  status?: Status;
};
type Row = Pick<Competition, "id" | "title" | "game" | "cover" | "format"> & {
  cursor: number;
  playerCount: number;
  status: Status;
  clanId: string | null;
  clanName: string | null;
  clanLogo: string | null;
};
const pageSize = 12;

// Older events can store the short name, the full name or the game ID.
const keys = ({ id, name }: Game) =>
  id === "mlbb" ? [id, name, "Mobile Legends"] : [id, name];
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// SQLite lower() only folds ASCII. Build the expression from fixed characters.
const searchText = Array.from("áéíóúüñÁÉÍÓÚÜÑōŌ").reduce(
  (text, c) => `replace(${text},'${c}','${fold(c)}')`,
  "lower(title || ' ' || coalesce(clanName,''))",
);

const query = `
 WITH events AS (
   SELECT e.rowid AS cursor, e.id,c.id AS clanId,
     json_extract(e.body,'$.title') AS title,
     json_extract(e.body,'$.game') AS game,
     json_extract(e.body,'$.cover') AS cover,
     json_extract(e.body,'$.format') AS format,
     json_array_length(e.body,'$.players') AS playerCount,
     json_array_length(e.body,'$.awards') AS awards,
     json_array_length(e.body,'$.prizes') AS prizes,
     json_extract(e.body,'$.results') <> '{}' AS played,
     json_extract(c.body,'$.name') AS clanName,
     json_extract(c.body,'$.logo') AS clanLogo
   FROM resources e
   LEFT JOIN resources c ON c.owner=e.owner AND c.collection='clans'
     AND c.id=json_extract(e.body,'$.clanId')
   WHERE e.collection='events' AND json_extract(e.body,'$.visibility')='public'
     AND e.rowid < ? AND (?='' OR c.id=?)
 ), listings AS (
   SELECT cursor,id,title,game,cover,format,playerCount,clanId,clanName,clanLogo,
     CASE
       WHEN (format='wheel' AND awards=prizes) OR (format<>'wheel' AND awards>0) THEN 'Finalizado'
       WHEN played OR awards>0 THEN 'En curso'
       ELSE 'Pendiente'
     END AS status
   FROM events
   WHERE (?='todos' OR (format='wheel')=(?='sorteos'))
     AND (?='' OR game IN (SELECT value FROM json_each(?)))
 )
 SELECT * FROM listings
 WHERE (?='' OR status=?)
   AND (?='' OR instr(${searchText},?)>0 OR game IN (SELECT value FROM json_each(?)))
 ORDER BY cursor DESC LIMIT ?`;

export async function directory(
  db: D1Database,
  { type, before, q, clan = "", game = "", status }: Filter,
) {
  const selected = gameFor(game);
  const term = fold(q);
  const matches = term
    ? games
        .filter((g) => fold([g.id, g.name, g.aliases].join(" ")).includes(term))
        .flatMap(keys)
    : [];
  const { results } = await db
    .prepare(query)
    .bind(
      before,
      clan,
      clan,
      type,
      type,
      game,
      JSON.stringify(selected ? keys(selected) : []),
      status ?? "",
      status ?? "",
      term,
      term,
      JSON.stringify(matches),
      pageSize + 1,
    )
    .all<Row>();
  const items = results
    .slice(0, pageSize)
    .map(({ cursor, clanId, clanName, clanLogo, ...event }) => ({
      ...event,
      clan:
        clanId && clanName
          ? { id: clanId, name: clanName, logo: clanLogo ?? "kiba" }
          : undefined,
    }));
  return {
    items,
    next: results.length > pageSize ? results[pageSize - 1].cursor : null,
  };
}
