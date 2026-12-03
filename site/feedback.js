import { semitonesAway, tolerance } from "./pitch.js";

export function directionTone(cents) {
  if (cents === null) return "neutral";
  if (cents < -tolerance) return "low";
  if (cents > tolerance) return "high";
  return "tuned";
}

export const pitchTone = cents => semitonesAway(cents) ? "miss" : directionTone(cents);
export const mark = (text, tone) => `<span class="result-mark tone-${tone}">${text}</span>`;
