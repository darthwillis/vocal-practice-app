import { degree, name } from "./music.js";
import { verdict, semitonesAway, tolerance } from "./pitch.js";
import { directionTone, mark } from "./feedback.js";

const key = "pitchbook.practice.v1";
const limit = 200;
const valid = t => t && ["ear", "technique"].includes(t.section) &&
  Number.isSafeInteger(t.time) && Number.isInteger(t.root) && t.root >= 24 && t.root <= 83 &&
  Array.isArray(t.notes) && t.notes.length > 0 && t.notes.length <= 31 &&
  t.notes.every(n => n && Number.isInteger(n.offset) && n.offset >= -3 && n.offset <= 14 &&
    (n.cents === null || Number.isFinite(n.cents)));
function read() {
  const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(rows) || !rows.every(valid)) throw new Error("Unrecognized practice log data.");
  return rows;
}
export function save(section, root, results) {
  const take = { time: Date.now(), section, root, notes: results.map(({ offset, cents }) => ({ offset, cents })) };
  localStorage.setItem(key, JSON.stringify([...read(), take].slice(-limit)));
}
export function summarize(rows) {
  const groups = new Map(), totals = { scored: 0, skipped: 0, different: 0 };
  const intervals = new Map();
  for (const { notes } of rows) notes.forEach(({ offset, cents }, i) => {
    if (cents === null) { totals.skipped++; return; }
    totals.scored++;
    const previous = notes[i - 1];
    if (previous && previous.cents !== null) {
      const step = offset - previous.offset;
      if ([3, 4, 7].includes(Math.abs(step))) {
        if (!intervals.has(step)) intervals.set(step, { narrow: 0, inTune: 0, wide: 0, reversed: 0, sum: 0 });
        const group = intervals.get(step);
        const widthError = Math.sign(step) * (cents - previous.cents);
        if (Math.abs(step) * 100 + widthError < 0) group.reversed++;
        else {
          group.sum += widthError;
          group[widthError < -tolerance ? "narrow" : widthError > tolerance ? "wide" : "inTune"]++;
        }
      }
    }
    if (semitonesAway(cents)) { totals.different++; return; }
    const labels = [degree(offset), i === 0 ? "First note" : "Later notes"];
    if (i) labels.push(offset === notes[i - 1].offset ? "Repeated" : offset > notes[i - 1].offset ? "Ascending" : "Descending");
    for (const label of labels) {
      if (!groups.has(label)) groups.set(label, { n: 0, sum: 0, Sharp: 0, Flat: 0, "In tune": 0 });
      const g = groups.get(label); g.n++; g.sum += cents; g[verdict(cents)]++;
    }
  });
  return { groups, totals, intervals };
}
const signed = n => n > 0 ? `+${n}` : String(n);
const countCell = (value, tone) => `<td>${value ? mark(value,tone) : '<span class="empty-stat">0</span>'}</td>`;
function averageCell(sum, n) {
  if (!n) return '<td class="empty-stat">—</td>';
  const avg = Math.round(sum / n);
  return `<td class="result-ink tone-${directionTone(avg)}">${signed(avg)}</td>`;
}
function intervalTable(intervals) {
  const types = [[3, "Minor third"], [4, "Major third"], [7, "Perfect fifth"]];
  const body = types.flatMap(([size, label]) => [1,-1].map(direction => {
    const g = intervals.get(size * direction);
    const n = g ? g.narrow + g.inTune + g.wide : 0;
    return `<tr><th scope="row">${label} ${direction > 0 ? "up" : "down"}</th>${countCell(g?.narrow,"low")}${countCell(g?.inTune,"tuned")}${countCell(g?.wide,"high")}${countCell(g?.reversed,"miss")}${averageCell(g?.sum,n)}</tr>`;
  })).join("");
  return `<h3 class="log-section">Interval width</h3><p class="hint">Only direct jumps with two scored notes count. If both notes are equally sharp or flat, the interval is still in tune. Within ±${tolerance}¢ is in tune; a positive average means wide. Opposite-direction jumps count separately and do not affect the average.</p>
    <div class="tablewrap"><table aria-label="Interval width by size and direction"><thead><tr><th>Jump</th><th class="result-ink tone-low">Narrow</th><th class="result-ink tone-tuned">In tune</th><th class="result-ink tone-high">Wide</th><th class="result-ink tone-miss">Reversed</th><th>Avg ¢</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="hint">Do–Mi–Sol has two thirds, not a direct fifth. The current exercises contain no direct fifths.</p>`;
}
export function renderLog(container, summary) {
  let rows;
  try { rows = read(); }
  catch { container.innerHTML = "<p>The saved log could not be read. Browser storage may be unavailable, or its data may be damaged.</p>"; }
  summary.hidden = !rows;
  container.scrollTop = 0;
  if (rows) {
    const { groups, totals, intervals } = summarize(rows);
    const labels = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Ti", "First note", "Later notes", "Ascending", "Descending", "Repeated"];
    summary.innerHTML = `<b>${rows.length} graded take${rows.length === 1 ? "" : "s"}</b> · ${totals.scored} scored beats (${totals.different ? mark(`${totals.different} on a different note or octave`,"miss") : "0 on a different note or octave"}) · ${totals.skipped ? mark(`${totals.skipped} unscored`,"neutral") : "0 unscored"}`;
    container.innerHTML = (groups.size ? `<h3 class="log-section">Where your pitch lands</h3><p class="hint">Tuning trends use beats nearest the target note. Different notes and octaves count separately, not as sharp or flat. Opposite errors can average to zero.</p>
        <div class="tablewrap"><table aria-label="Pitch landing by group"><thead><tr><th>Group</th><th>Beats</th><th class="result-ink tone-low">Flat</th><th class="result-ink tone-tuned">In tune</th><th class="result-ink tone-high">Sharp</th><th>Avg ¢</th></tr></thead><tbody>${labels.filter(l => groups.has(l)).map(l => {
          const g = groups.get(l);
          return `<tr><th scope="row">${l}</th><td>${g.n}</td>${countCell(g.Flat,"low")}${countCell(g["In tune"],"tuned")}${countCell(g.Sharp,"high")}${averageCell(g.sum,g.n)}</tr>`;
        }).join("")}</tbody></table></div>` : `<p>Beats near the target note will appear here as tuning trends.</p>`) +
      intervalTable(intervals) +
      (rows.length ? `<h3 class="log-section">Latest takes</h3><ol class="recent">${rows.slice(-5).reverse().map(t => `<li>${new Date(t.time).toLocaleDateString()} · ${t.section === "ear" ? "Ear training" : "Technique"} in ${name(t.root)} · ${t.notes.filter(n => n.cents !== null).length}/${t.notes.length} beats scored</li>`).join("")}</ol>` : "") +
      `<p class="hint">Last ${limit} graded takes in this browser only. Unscored beats don’t affect averages. Nothing syncs across devices; clearing site data removes the log. Audio is never stored in it.</p>`;
  }
  if (!rows || rows.length) {
    const button = document.createElement("button");
    button.className = "outline danger"; button.textContent = "Clear practice log";
    button.onclick = () => {
      if (!window.confirm("Permanently clear the practice log in this browser?")) return;
      try { localStorage.removeItem(key); renderLog(container, summary); }
      catch { button.textContent = "Could not clear browser storage"; }
    };
    container.append(button);
  }
}
