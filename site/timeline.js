import { name } from "./music.js";
import { tolerance } from "./pitch.js";

const left = 44, right = 18;
const round = v => Number(v.toFixed(2));
export function timelineMarkup({ duration, envelope, points, windows, rests, graded }, visualCueSeconds) {
  const width = Math.max(410, 65 * windows.length + left + right);
  const x = t => round(left + t / duration * (width - left - right));
  const pitches = [...points.filter(p => p.midi !== null).map(p => p.midi), ...windows.map(w => w.target)];
  const low = pitches.length ? Math.floor(Math.min(...pitches)) - 1 : 45;
  const high = pitches.length ? Math.max(low + 4, Math.ceil(Math.max(...pitches)) + 1) : 52;
  const y = midi => round(143 - (midi - low) * 112 / (high - low));
  let grid = "";
  for (let m = low; m <= high; m += Math.max(1, Math.ceil((high - low) / 5))) {
    grid += `<path d="M${left} ${y(m)}H${width-right}" stroke="#d7ded6"/><text x="5" y="${y(m)+4}">${name(m)}</text>`;
  }
  const targets = windows.map(w => {
    const a = x(w.start), b = x(w.end), mid = (a+b)/2;
    return `<g class="score-window"><title>Beat ${w.index+1}: ${name(w.target)}, ${w.start.toFixed(2)}–${w.end.toFixed(2)} s</title>
      <rect x="${a}" y="24" width="${round(b-a)}" height="122" fill="#73937b" opacity=".12"/>
      <path d="M${a} 22v124 M${b} 22v124" fill="none" stroke="#799381" stroke-dasharray="2 3"/>
      <path d="M${a} ${y(w.target)}H${b}" stroke="#41524a" stroke-dasharray="5 3" stroke-width="2"/>
      <text x="${mid}" y="15" text-anchor="middle">${w.index+1}·${name(w.target)}</text></g>`;
  }).join("");
  const marks = points.filter(p => p.midi !== null).map(p => {
    const a = x(p.time), b = y(p.midi), error = Math.abs(p.cents);
    const label = `${p.time.toFixed(2)} s · ${name(Math.round(p.midi))}${p.cents === null ? " · ungraded" : ` · ${p.cents > 0 ? "+" : ""}${p.cents} cents`}`;
    if (p.cents === null || error <= tolerance) return `<circle cx="${a}" cy="${b}" r="${p.cents === null ? 1.8 : 3.2}" fill="${p.cents === null ? "#677778" : "#237248"}"><title>${label}</title></circle>`;
    if (error < 50) return `<path d="M${a} ${b-4}l4 4-4 4-4-4z" fill="#edb626" stroke="#825f0b"><title>${label}</title></path>`;
    return `<path d="M${a-3} ${b-3}l6 6m0-6-6 6" fill="none" stroke="#ac3934" stroke-width="2.2"><title>${label}</title></path>`;
  }).join("");
  const bottom = 206, num = envelope.length;
  const firstPitch = points.find(p => p.midi !== null)?.time;
  const cueKnown = Number.isFinite(visualCueSeconds) && visualCueSeconds <= duration;
  const markers = !graded ? "" :
    (cueKnown ? `<path d="M${x(visualCueSeconds)} 174v32" stroke="#304958" stroke-width="2"><title>Visual sing cue</title></path>` : "") +
    (firstPitch !== undefined ? `<path d="M${x(firstPitch)} 174v32" stroke="#8b4b28" stroke-width="2" stroke-dasharray="3 2"><title>First detected pitch</title></path>` : "");
  const level = envelope.map((rms, i) => {
    const db = Math.max(-72, Math.min(0, 20 * Math.log10(rms || 1e-8)));
    return `${x(duration*(i+.5)/num)},${round(bottom - (db+72)*.43)}`;
  }).join(" ");
  const chart = `<svg class="take-plot" viewBox="0 0 ${width} 231" style="min-width:${Math.max(300, windows.length*55)}px" role="img" aria-label="Recorded pitch and input level from zero to ${duration.toFixed(2)} seconds${graded ? ', with target notes and scoring windows' : ', without pitch grades'}">
    ${grid}${targets}${rests.map(r => `<text x="${x((r.start+r.end)/2)}" y="15" text-anchor="middle">${r.index+1}·Rest</text>`).join("")}${marks}
    <text x="5" y="167">Input level · RMS (−72 to 0 dBFS)</text>
    <polygon points="${left},${bottom} ${level} ${width-right},${bottom}" fill="#769488"/>
    ${markers}
    <path d="M${left} ${bottom}H${width-right}" stroke="#53675e"/>
    ${[0,.25,.5,.75,1].map(f => `<text x="${x(f*duration)}" y="223" text-anchor="${f===1?"end":f===0?"start":"middle"}">${(f*duration).toFixed(1)} s</text>`).join("")}
    <line id="take-cursor" visibility="hidden" y1="20" y2="${bottom}" stroke="#233d38" stroke-width="2"/>
    </svg>`;
  return `<figure class="take-timeline"><figcaption>Take timeline</figcaption><div class="plot-scroll" tabindex="0" role="region" aria-label="Take timeline, scroll horizontally for longer phrases">${chart}</div>
    ${graded ? `<p class="hint">From recording start: visual cue (solid) ${cueKnown ? `≈${Math.round(visualCueSeconds*1000)} ms` : "not observed"} · first detected pitch (dotted) ${firstPitch !== undefined ? `≈${Math.round(firstPitch*1000)} ms` : "not found"}. These mark a screen update and a pitch sample, not a microphone latency measurement.</p>
    <div class="plot-key"><span><b class="good">●</b> In tune · ±${tolerance}¢</span><span><b class="near">◆</b> Slightly off · 26–49¢</span><span><b class="off">×</b> Off · 50¢ or more</span></div>
    <p class="hint">Each shaded span runs from the first to last analysis frame for that note; its dashed horizontal line is the target. Above is sharp, below is flat. Gray dots are not graded; gaps mean no clear pitch.</p>` :
    `<p class="hint">Gray dots show detected pitch, not a grade. Gaps mean no clear pitch.</p>`}</figure>`;
}

export function movePlayhead(fraction) {
  const line = document.getElementById("take-cursor");
  if (!line) return;
  if (fraction === null) { line.setAttribute("visibility","hidden"); return; }
  const svg = line.ownerSVGElement, width = svg.viewBox.baseVal.width;
  const x = left + Math.max(0, Math.min(1, fraction)) * (width - left - right);
  line.setAttribute("x1", x); line.setAttribute("x2", x); line.setAttribute("visibility","visible");
  const box = svg.parentElement, px = x / width * svg.clientWidth;
  if (px < box.scrollLeft || px > box.scrollLeft + box.clientWidth) box.scrollLeft = px - 25;
}
