import { techniques } from "./music.js";

export const warmPatterns = [
  ["Major triad · 1–3–5–3–1", techniques[1][1]],
  ["Fifth slide · 1–5–1 (two beats per note)", [0,7,0], 2],
  ["Three-note scale · 1–2–3–2–1", [0,2,4,2,0]],
  ["Five-note scale · 1–2–3–4–5–4–3–2–1", techniques[0][1]],
  ["Descending scale · 5–4–3–2–1", [7,5,4,2,0]]
];
export const warmTakeLimit = 8 * 60;

export function warmupPlan(start, end, finish, path, [, pattern, beatsPerNote = 1], bpm) {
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
  const sungBeats = pattern.length * beatsPerNote;
  const oldChordBeat = sungBeats - (beatsPerNote === 2 ? 1 : 0);
  const passStarts = roots.map((_,i) => i * (oldChordBeat + 3));
  const chords = roots.slice(0,-1).flatMap((root,i) => {
    const on = passStarts[i] + oldChordBeat;
    return [{on, root}, {on:on + 1, root:roots[i+1]}];
  });
  const beat = 60 / bpm;
  const totalBeats = passStarts.at(-1) + sungBeats;
  return { start, roots, pattern, beatsPerNote, oldChordBeat, totalBeats, chords, passStarts, beat, duration: beat * totalBeats,
    low: Math.min(...roots) + Math.min(...pattern), high: Math.max(...roots) + Math.max(...pattern) };
}
