import { name } from "./music.js";

export const midiByteLimit = 1024 * 1024;
export const songPhraseLimit = 120;
export const escapeText = text => String(text).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

export async function readMidi(bytes) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (bytes.length > midiByteLimit) throw new Error("Choose a MIDI file under 1 MiB.");
  if (bytes.length < 14 || view.getUint32(0) !== 0x4d546864) throw new Error("Not a Standard MIDI File. Choose a .mid or .midi file.");
  if (view.getUint16(8) > 1 || !view.getUint16(12) || view.getUint16(12) & 0x8000) throw new Error("Use a type 0 or 1 MIDI file with musical beat timing.");
  const count=view.getUint16(10), headerSize=view.getUint32(4);
  if (!count || headerSize<6) throw new Error("Invalid MIDI header.");
  let at=8+headerSize;
  for (let i=0;i<count;i++) {
    if (at+8>bytes.length || view.getUint32(at)!==0x4d54726b) throw new Error("Missing MIDI track data.");
    at+=8+view.getUint32(at+4);
    if (at>bytes.length) throw new Error("Truncated MIDI track.");
  }
  const {default: {Midi}} = await import("./vendor/midi.js");
  const midi = new Midi(bytes), header = midi.header;
  if (!header.tempos.length || header.tempos[0].ticks > 0) header.tempos.unshift({ticks:0,bpm:120});
  header.update();
  if (header.tempos.some(t => !(t.bpm > 0 && Number.isFinite(t.bpm)))) throw new Error("The MIDI tempo map is invalid.");
  const tracks = midi.tracks.filter(t => t.notes.length).map((t,i) => {
    const notes = t.notes.map(n => ({ midi:n.midi, start:n.time, end:n.time+n.duration })).filter(n=>n.end>n.start);
    if (notes.length > 20000 || notes.some(n=>!Number.isInteger(n.midi) || n.midi<0 || n.midi>127 || !Number.isFinite(n.end) || n.start<0))
      throw new Error("This MIDI track is too large or contains invalid notes.");
    return { label:`${i+1}. ${t.name.trim() || t.instrument.name} · Ch ${t.channel+1}`, drum:t.instrument.percussion, notes };
  }).filter(t => t.notes.length);
  if (!tracks.length) throw new Error("This MIDI file contains no playable notes.");
  const bars = [], meters = header.timeSignatures;
  let tick=0, meter=0, tempo=0, signature=[4,4];
  while (tick < midi.durationTicks) {
    while (meter < meters.length && meters[meter].ticks <= tick) signature=meters[meter++].timeSignature;
    while (tempo+1 < header.tempos.length && header.tempos[tempo+1].ticks <= tick) tempo++;
    const length = header.ppq * signature[0] * 4 / signature[1];
    if (!Number.isFinite(length) || length < 1 || bars.length >= 4096) throw new Error("Unsupported MIDI meter or length (maximum 4096 bars).");
    // Keep trailing rests in the last measure so a loop lands on the next downbeat.
    const next = Math.min(tick+length, meters[meter]?.ticks ?? Infinity);
    const pulseTicks=header.ppq*4/signature[1], beats=[];
    for (let n=0;n<signature[0] && tick+n*pulseTicks<next;n++) beats.push(header.ticksToSeconds(tick+n*pulseTicks));
    bars.push({start:header.ticksToSeconds(tick), end:header.ticksToSeconds(next), bpm:header.tempos[tempo].bpm,
      count:signature[0], unit:signature[1], beats});
    tick=next;
  }
  if (!bars.length || !Number.isFinite(bars.at(-1).end)) throw new Error("No usable musical timeline in this file.");
  return { tracks, bars };
}

function overlapping(notes) {
  let end = -Infinity;
  for (const n of notes) {
    if (n.start < end - Math.min(.02,(n.end-n.start)/2)) return true;
    end = Math.max(end,n.end);
  }
  return false;
}
export function trackBars(song,track) {
  const notes=song.tracks[track].notes;
  const first=song.bars.findIndex(b=>b.end>notes[0].start)+1;
  const end=notes.reduce((last,n)=>Math.max(last,n.end),0);
  const last=song.bars.findLastIndex(b=>b.start<end)+1;
  return {first,last};
}
export function chooseTrack(song,track) {
  const {first,last}=trackBars(song,track);
  return {track,from:first,to:Math.min(first+3,last)};
}
export function initialTrack(song) {
  const index=song.tracks.findIndex(t=>!t.drum && !overlapping(t.notes));
  return chooseTrack(song,index >= 0 ? index : 0);
}
export function songPhrase(song,{track,from,to,speed,transpose}) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from<1 || to<from || to>song.bars.length)
    return {error:`Choose a start and end bar between 1 and ${song.bars.length}, in order.`};
  const t=song.tracks[track], first=song.bars[from-1], end=song.bars[to-1].end, factor=100/speed;
  let bar=from;
  const notes=t.notes.filter(n=>n.end>first.start && n.start<end).map(n=>{
    while (bar<to && n.start>=song.bars[bar-1].end) bar++;
    return {midi:n.midi+transpose,bar,start:(Math.max(n.start,first.start)-first.start)*factor,
      duration:(Math.min(end,n.end)-Math.max(n.start,first.start))*factor};
  });
  const duration=(end-first.start)*factor;
  if (!notes.length) return {error:"There are no notes on this track in the selected bars."};
  if (duration>songPhraseLimit || notes.length>256) return {error:"Choose a shorter passage (up to 2 minutes and 256 notes)."};
  if (notes.some(n=>n.midi<0 || n.midi>127)) return {error:"This transposition puts notes outside the MIDI range."};
  const ungradable=t.drum ? "Drum track: select a pitched melody for grading." :
    overlapping(notes.map(n=>({...n,end:n.start+n.duration}))) ? "Overlapping notes: audition this part, then choose a single-note melody track or passage to grade." :
    notes.some(n=>n.midi<21 || n.midi>97) ? "Outside the supported singing range (A0–C♯7). Transpose this phrase before grading." : "";
  const pulses=song.bars.slice(from-1,to).flatMap((b,i)=>b.beats.map((time,j)=>({
    time:(time-first.start)*factor,bar:from+i,number:j+1,count:b.count
  })));
  if (pulses.length>2048) return {error:"Choose a shorter passage (up to 2048 metronome beats)."};
  return {notes,duration,pulses,beat:60/first.bpm*4/first.unit*factor,ungradable,from,to};
}

// Interpolate between actual MIDI beat times, not an average tempo for the selection.
export function songBeatAt({pulses,duration},elapsed) {
  if (elapsed<0 || elapsed>=duration) return null;
  let lo=0, hi=pulses.length;
  while (lo+1<hi) {
    const mid=Math.floor((lo+hi)/2);
    if (pulses[mid].time<=elapsed) lo=mid; else hi=mid;
  }
  const pulse=pulses[lo], end=pulses[lo+1]?.time ?? duration;
  return {pulse,phase:lo+(elapsed-pulse.time)/(end-pulse.time)};
}

export function pianoRoll(phrase) {
  if (phrase.error) return `<p>${escapeText(phrase.error)}</p>`;
  const {notes,duration}=phrase, pitches=notes.map(n=>n.midi), lo=Math.min(...pitches), hi=Math.max(...pitches);
  const y=m=>10+(hi-m)*62/Math.max(4,hi-lo);
  let lastLabel=-Infinity,lastTick=-Infinity;
  const grid=phrase.pulses.map(p=>{
    const x=4+p.time/duration*440, downbeat=p.number===1;
    if (!downbeat && x-lastTick<4) return "";
    lastTick=x;
    const label=downbeat && x-lastLabel>=35;
    if (label) lastLabel=x;
    return `<line x1="${x}" x2="${x}" y1="2" y2="82" stroke="${downbeat?"#8b9b8c":"#d4dbd0"}"/>${label?`<text x="${x}" y="98" font-size="10">Bar ${p.bar}</text>`:""}`;
  }).join("");
  return `<span class="eyebrow">MIDI reference · bars ${phrase.from}–${phrase.to}</span>
    <svg class="song-roll" viewBox="0 0 450 103" role="img" aria-label="Piano roll: ${notes.length} notes from ${name(lo)} to ${name(hi)}, with bar and beat lines">
      <g class="midi-grid">${grid}</g>
      ${notes.map(n=>`<rect x="${4+n.start/duration*440}" y="${y(n.midi)}" width="${Math.max(1,n.duration/duration*440)}" height="5" rx="1"><title>Bar ${n.bar} · ${name(n.midi)} · ${n.start.toFixed(2)} s</title></rect>`).join("")}
      <line id="midi-cursor" x1="0" x2="0" y1="2" y2="84" visibility="hidden" stroke="#ad5837" stroke-width="2"/></svg>
    <span id="midi-position" class="eyebrow" aria-live="off"></span>
    <p class="hint">${notes.length} notes · ${duration.toFixed(1)} s · ${name(lo)}–${name(hi)}. ${phrase.ungradable || "Sing from the count-in. No live pitch hints."}</p>`;
}

export async function importMidi(file) {
  if (file.size > midiByteLimit) throw new Error("Choose a MIDI file under 1 MiB.");
  const data=await file.arrayBuffer();
  return new Promise((resolve,reject) => {
    const worker=new Worker(new URL("./midi-worker.js",import.meta.url),{type:"module"});
    const finish=(error,song) => { clearTimeout(timer); worker.terminate(); if (error) reject(new Error(error)); else resolve(song); };
    const timer=setTimeout(()=>finish("MIDI import timed out. Try a smaller arrangement."),10000);
    worker.onmessage=({data})=>finish(data.error,data.song);
    worker.onerror=()=>finish("MIDI import failed. Try another Standard MIDI File.");
    worker.postMessage(data,[data]);
  });
}
