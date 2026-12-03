const A = [0, 2, 4, 5, 7, 5, 4, 2, 0];
const B = [0, 4, 7, 4, 0];
const C = [-3, -1, 0, 2, 4, 2, 0, -1, -3];
const D = [-3, 0, 4, 0, -3];
const U = [0, 4, 2, 5, 4, 7, 5, 9, 7, 11, 9, 12, 14, 11, 12];
const V = [12, 9, 11, 7, 9, 5, 7, 4, 5, 2, 4, 0, 2, -1, 0];

export const techniques = [
  ["Major five-note scale", A], ["Major arpeggio", B], ["Minor five-note scale", C],
  ["Minor arpeggio", D], ["Major & minor sequence", [...A, null, ...B, -1, -3, null, ...C, null, ...D]],
  ["Ascending thirds", U], ["Descending thirds", V], ["Thirds round trip", [...U, null, ...V]]
];
export const chart = "ddd ddr drd drr drm dmr ddm dmd dmm mmm mmd mdm mdd mrd mdr mmr mrm mrr rrr rrd rdr rdd rdm rmd rrm rmr rmm".split(" ");
export const earNotes = index => [...chart[index]].map(d => ({ d: 0, r: 2, m: 4 })[d]);
export const keys = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const major = ["Do", "", "Re", "", "Mi", "Fa", "", "Sol", "", "La", "", "Ti"];
export const name = midi => keys[midi % 12] + (Math.floor(midi / 12) - 1);
export const degree = offset => major[(offset % 12 + 12) % 12];
export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
export function metronomeFrame(elapsedBeats) {
  if (elapsedBeats < 0) return { count: 0, position: 0 };
  return {
    count: Math.floor(elapsedBeats) % 4 + 1,
    position: (1 - Math.cos(Math.PI * elapsedBeats)) / 2
  };
}
export const reference = (section, mode, offsets) => section === "technique" && mode === "phrase" ? offsets : [0];
export function deck(shuffle) {
  const cards = chart.map((_, i) => i);
  if (shuffle) for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
