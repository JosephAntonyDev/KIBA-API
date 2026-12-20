import type { Competition } from "../../../core/events/model";

type Filter = { type: "todos" | "torneos" | "sorteos"; before: number };
const pageSize = 12;

export async function directory(db: D1Database, { type, before }: Filter) {
  const { results } = await db
    .prepare(
      `SELECT rowid AS cursor,
 id, json_extract(body,'$.title') AS title, json_extract(body,'$.game') AS game,
 json_extract(body,'$.cover') AS cover, json_extract(body,'$.format') AS format,
 json_array_length(body,'$.players') AS playerCount,
 json_array_length(body,'$.awards') AS awards,
 json_array_length(body,'$.prizes') AS prizes,
 json_extract(body,'$.results') <> '{}' AS played
 FROM resources
 WHERE collection='events' AND json_extract(body,'$.visibility')='public'
 AND rowid < ? AND (?='todos' OR (json_extract(body,'$.format')='wheel')=(?='sorteos'))
 ORDER BY rowid DESC LIMIT ?`,
    )
    .bind(before, type, type, pageSize + 1)
    .all<
      Pick<Competition, "id" | "title" | "game" | "cover" | "format"> & {
        cursor: number;
        playerCount: number;
        awards: number;
        prizes: number;
        played: number;
      }
    >();
  const items = results
    .slice(0, pageSize)
    .map(
      ({
        id,
        title,
        game,
        cover,
        format,
        playerCount,
        awards,
        prizes,
        played,
      }) => {
        const finished = format === "wheel" ? awards === prizes : awards > 0;
        return {
          id,
          title,
          game,
          cover,
          format,
          playerCount,
          status: finished
            ? "Finalizado"
            : awards || played
              ? "En curso"
              : "Pendiente",
        };
      },
    );
  return {
    items,
    next: results.length > pageSize ? results[pageSize - 1].cursor : null,
  };
}
