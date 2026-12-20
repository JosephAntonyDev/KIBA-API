import { draw, type RandomSource } from "../../../core/raffle/application";
import type { Competition } from "../../../core/events/model";
import { Problem } from "../../shared/ports";
export function spin(event: Competition, random: RandomSource) {
  if (event.format !== "wheel" || event.awards.length >= event.prizes.length)
    throw new Problem(409, "No hay giros disponibles.");
  return draw(event, random).event;
}
