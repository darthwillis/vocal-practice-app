import { keys } from "./music.js";
const letters = "CDEFGAB", naturals = [0, 2, 4, 5, 7, 9, 11];

// Spell Do, Re and Mi diatonically rather than substituting enharmonic pitch names.
export function staff(root, offsets) {
  const first = letters.indexOf(keys[root % 12][0]), octave = Math.floor(root / 12) - 1;
  const shift = Math.max(0, 4 - octave);
  let notes = "", names = [];
  offsets.forEach((offset, i) => {
    const index = first + [0, 2, 4].indexOf(offset);
    const letter = index % 7, oct = octave + Math.floor(index / 7);
    const delta = root + offset - (12 * (oct + 1) + naturals[letter]);
    const acc = delta > 0 ? "♯" : delta < 0 ? "♭" : "";
    names.push(letters[letter] + acc + oct);
    const y = 62 - ((oct + shift - 4) * 7 + letter - 2) * 4;
    const x = 70 + 59 * i;
    let ledger = "";
    for (let l = 70; l <= y; l += 8) ledger += `<path d="M${x - 11} ${l}h22"/>`;
    for (let l = 22; l >= y; l -= 8) ledger += `<path d="M${x - 11} ${l}h22"/>`;
    notes += `<g data-slot="${i}">${ledger}<text x="${x - 21}" y="${y + 5}" stroke="none" fill="currentColor" font-size="17">${acc}</text><ellipse cx="${x}" cy="${y}" rx="6" ry="3.9" fill="currentColor" transform="rotate(-17 ${x} ${y})"/><path d="${y >= 46 ? `M${x + 5} ${y - 1}v-23` : `M${x - 5} ${y + 1}v23`}"/></g>`;
  });
  return `<span class="eyebrow">Treble staff${shift ? ` · sounds ${shift === 1 ? "one octave" : "two octaves"} lower` : ""}</span><svg class="staff" viewBox="0 0 230 84" role="img" aria-label="Treble staff: ${names.join(", ")}"><g stroke="currentColor" stroke-width="1">${[30, 38, 46, 54, 62].map(y => `<path d="M4 ${y}h220"/>`).join("")}</g><text x="9" y="61" font-size="43" fill="currentColor">𝄞</text><g stroke="currentColor" stroke-width="1.5">${notes}</g></svg>`;
}
