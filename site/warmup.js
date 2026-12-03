import { techniques } from "./music.js";

export const warmPatterns = [
  ["Major triad · 1–3–5–3–1", techniques[1][1]],
  ["Fifth · 1–5–1", [0,7,0]],
  ["Three-note scale · 1–2–3–2–1", [0,2,4,2,0]],
  ["Five-note scale · 1–2–3–4–5–4–3–2–1", techniques[0][1]],
  ["Descending scale · 5–4–3–2–1", [7,5,4,2,0]]
];
export const warmTakeLimit = 8 * 60;

export function warmupPlan(start, end, finish, path, pattern, bpm) {
  const direction = Math.sign(end - start);
  if (path === "past" && (!direction || Math.sign(finish - start) !== -direction)) {
    return { error: "For a route past the start, choose a turning root on one side of the starting root and a finishing root on the other." };
  }
  const roots = [start];
  function walk(to) {
    const from = roots.at(-1), step = Math.sign(to - from);
    for (let n = 1; n <= Math.abs(to - from); n++) roots.push(from + n * step);
  }
  walk(end);
  if (path !== "one") walk(path === "back" ? start : finish);
  const notes = [], chords = [], passStarts = [];
  for (const root of roots) {
    if (notes.length) {
      const on = notes.length;
      chords.push({ on, root: roots[passStarts.length-1] }, { on: on + .5, root });
      notes.push(null, null); // Chord handoff on 1-and, then a completely silent beat.
    }
    passStarts.push(notes.length);
    notes.push(...pattern.map(offset => root - start + offset));
  }
  const beat = 60 / bpm;
  return { start, roots, pattern, notes, chords, passStarts, beat, duration: beat * notes.length,
    low: Math.min(...roots) + Math.min(...pattern), high: Math.max(...roots) + Math.max(...pattern) };
}
