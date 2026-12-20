import type { Competition } from "../../../core/events/model";
import type { Snapshot } from "../../shared/ports";
export interface Links {
  current(id: string): Promise<string | null>;
  enable(id: string): Promise<string>;
  disable(id: string): Promise<void>;
}
export type Watch = (
  token: string,
  revision: number,
) => Promise<Snapshot<Competition | null> | null>;

export function spectatorView(event: Competition) {
  const {
    title,
    game,
    clan,
    format,
    cover,
    players,
    prizes,
    plan,
    qualifiers,
    results,
    awards,
  } = event;
  return {
    title,
    game,
    clan,
    format,
    cover,
    players,
    prizes,
    plan,
    qualifiers,
    results,
    awards,
  };
}
