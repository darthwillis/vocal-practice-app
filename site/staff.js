import { keys } from "./music.js";
const letters = "CDEFGAB", naturals = [0, 2, 4, 5, 7, 9, 11];

// Spell scale degrees diatonically, including La and Ti below Do.
export function staff(root, offsets) {
  const first = letters.indexOf(keys[root % 12][0]), octave = Math.floor(root / 12) - 1;
  const shift = 4 - octave, columns = Math.min(8, offsets.length), width = 52 + columns * 34;
  const systems = [], names = [];
  offsets.forEach((offset, i) => {
    const row = Math.floor(i / columns), x = 56 + 34 * (i % columns);
    if (i % columns === 0) systems[row] = "";
    if (offset === null) {
      names.push("Rest");
      systems[row] += `<g data-slot="${i}"><title>One beat of rest</title><path fill="currentColor" stroke="none" d="M${x-4} 33l8 7-5 7 6 6q-8-4-7 4q-9-10 2-9l-5-5 5-6z"/></g>`;
      return;
    }
    const index = first + 7*Math.floor(offset/12) + naturals.indexOf((offset%12+12)%12);
    const letter = (index % 7 + 7) % 7, oct = octave + Math.floor(index / 7);
    const delta = root + offset - (12 * (oct + 1) + naturals[letter]);
    const acc = delta > 0 ? "♯" : delta < 0 ? "♭" : "";
    names.push(letters[letter] + acc + oct);
    const y = 62 - ((oct + shift - 4) * 7 + letter - 2) * 4;
    let ledger = "";
    for (let l = 70; l <= y; l += 8) ledger += `<path d="M${x - 11} ${l}h22"/>`;
    for (let l = 22; l >= y; l -= 8) ledger += `<path d="M${x - 11} ${l}h22"/>`;
    systems[row] += `<g data-slot="${i}"><title>${names.at(-1)}</title>${ledger}<text x="${x - 20}" y="${y + 5}" stroke="none" fill="currentColor" font-size="17">${acc}</text><ellipse cx="${x}" cy="${y}" rx="6" ry="3.9" fill="currentColor" transform="rotate(-17 ${x} ${y})"/><path d="${y >= 46 ? `M${x + 5} ${y - 1}v-23` : `M${x - 5} ${y + 1}v23`}"/></g>`;
  });
  const drawing = systems.map((notes,row) => `<g transform="translate(0 ${row*86})"><g stroke="currentColor" stroke-width="1">${[30,38,46,54,62].map(y=>`<path d="M4 ${y}H${width-4}"/>`).join("")}</g><text x="6" y="61" font-size="43" fill="currentColor">𝄞</text><g stroke="currentColor" stroke-width="1.5">${notes}</g></g>`).join("");
  return `<span class="eyebrow">Treble staff · Do = ${keys[root%12]}${octave}${shift ? ` · sounds ${Math.abs(shift)} octave${Math.abs(shift) === 1 ? "" : "s"} ${shift > 0 ? "lower" : "higher"}` : ""}</span><svg class="staff" style="width:min(100%,${width*1.35}px)" viewBox="0 0 ${width} ${systems.length*86}" role="img" aria-label="Treble staff: ${names.join(", ")}">${drawing}</svg>`;
}
