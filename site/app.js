import { techniques, chart, earNotes, keys, degree, name, reference, deck, metronomeFrame } from "./music.js";
import { audio, microphone, capture, tones, pianoChord, accompany, metronome, metronomeAt, replay, stopPlayback, heardTime, prepareSound } from "./audio.js";
import { gradeTake, verdict, tolerance, semitonesAway } from "./pitch.js";
import { save, renderLog } from "./log.js";
import { directionTone, pitchTone, mark } from "./feedback.js";
import { staff } from "./staff.js";
import { wav } from "./wav.js";
import { timelineMarkup, movePlayhead } from "./timeline.js";
import { warmPatterns, warmupPlan, warmTakeLimit } from "./warmup.js";
import { chooseTrack, initialTrack, songPhrase, pianoRoll, songBeatAt, escapeText, importMidi, songPhraseLimit } from "./song.js";

const $ = id => document.getElementById(id);
const icon = id => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const sections = [
  ["warm", "Warm-up", "warm", "#warm-up"], ["technique", "Technique", "tech", "#technique"],
  ["ear", "Ear training", "ear", "#ear-training"], ["song", "Song work", "song", "#song-work"]
];
function sectionFromUrl() {
  const match = sections.find(([, , , hash]) => hash === location.hash);
  if (match) return match[0];
  const [id, , , hash] = sections[0];
  history.replaceState(history.state, "", hash);
  return id;
}
const warmups = [
  ["Lip trills", "Let your lips flutter gently as you follow the notes. Leave a beat to breathe between keys."],
  ["Gentle humming", "Hum the notes softly in a comfortable range."],
  ["Straw · in air", "Voice gently through the straw as you follow the pitches."],
  ["Straw · in water", "Use your teacher’s straw-in-water setup. Keep the bubbles gentle and even; pause to breathe between keys."],
  ["Nya nya nya", "Use a light “nya” on each note."],
  ["Vee vaa vee", "Sing vee–vaa–vee on the fifth slide. If it’s part of your lesson, open your arms comfortably on “vaa”.", 1],
  ["Open warm-up", "Use your own syllable or exercise. Choose a piano pattern or select Free time for a starting note only."]
];
const options = Object.fromEntries(sections.map(([id]) => [id, { key: 0, octave: 3, bpm: 80, preset: 0, warmup: 0, mode: "phrase", order: "chart", display: "solfege" }]));
Object.assign(options.warm, { warmPattern: 0, beatsPerNote: 1, route: "one", endRoot: 52, finishRoot: 45 });
const rootChoices = Array.from({ length: 60 }, (_, i) => [24+i, name(24+i)]);
const timers = Object.fromEntries(sections.map(([id]) => [id, { elapsed: 0, since: null }]));
let section = sectionFromUrl(), cards = deck(false), cardPos = 0;
let generation = 0, session = null, recording = null, lastTake = null, playing = null, playbackEnd = 0;
let micRequest = null;
let phase = "idle", ctx;
let cueFrame = 0, lastPulse = 0, meterSize = 4;
let clickEnabled = false;
let referenceSound = "piano";
let warmRun = null, replayPiano = null;
let songFile = null, melody = null, vocalClip = null, clipWave = null, songRetry = null;
let melodyStart = 0, nextMelodyStart = null, songClickBus = null;
const songChoice = {track:0,from:1,to:1,speed:100,transpose:0,loop:false,visual:true,click:false};
const sound = () => warmRun || melody ? "piano" : referenceSound;
const opt = () => options[section];
const root = () => (opt().octave + 1) * 12 + opt().key;
const isGraded = () => ["technique", "ear"].includes(section);
const seq = () => section === "technique" ? techniques[opt().preset][1] : section === "ear" ? earNotes(cards[cardPos]) : [];
const fmt = ms => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const select = (id, label, pairs, selected) => `<label><span id="${id}-label">${label}</span><select id="${id}" aria-labelledby="${id}-label">${pairs.map(([value, text]) => `<option value="${value}"${selected === value ? " selected" : ""}>${text}</option>`).join("")}</select></label>`;
const indexed = values => values.map((v, i) => [i, v]);
function say(text, error = false) { $("stage-status").textContent = text; $("stage-status").classList.toggle("error", error); }
function stopSound() {
  if (playing === "preview" && warmRun) { $("live-beat").textContent = ""; highlight(-1); }
  replayPiano?.disconnect(); replayPiano = null;
  songClickBus?.disconnect(); songClickBus=null; nextMelodyStart=null;
  stopPlayback(); playing = null; playbackEnd = 0;
  $("midi-cursor")?.setAttribute("visibility","hidden");
  if ($("midi-position")) $("midi-position").textContent="";
  clearCue();
  movePlayhead(null);
}
function discard() {
  generation++;
  recording?.cancel(); recording = null; session = null; phase = "idle";
  micRequest?.abort(); micRequest = null;
  stopSound(); lastTake = null; $("review").hidden = true; $("review").replaceChildren();
  $("live-beat").textContent = ""; say("");
}
function updateTimer() {
  const t = timers[section];
  const display = fmt(t.elapsed + (t.since === null ? 0 : performance.now() - t.since));
  if ($("clock").textContent !== display) $("clock").textContent = display;
  const action = t.since === null ? "Start" : "Pause";
  if ($("timer-toggle").textContent !== action) $("timer-toggle").textContent = action;
}
function pauseTimer() {
  const t = timers[section];
  if (t.since !== null) { t.elapsed += performance.now() - t.since; t.since = null; }
}
$("timer-toggle").onclick = () => { if (timers[section].since === null) timers[section].since = performance.now(); else pauseTimer(); updateTimer(); };
$("reset").onclick = () => { timers[section] = { elapsed: 0, since: null }; updateTimer(); };
$("tabs").innerHTML = sections.map(([id, label, glyph], i) => `<button role="tab" class="tab" id="tab-${id}" aria-controls="section">${icon(glyph)}${label}<span class="num" aria-hidden="true">0${i + 1}</span></button>`).join("");
function switchTo(id) {
  if (id === section) return;
  pauseTimer(); discard(); section = id;
  draw();
}
function selectTab(i) {
  const [id, , , hash] = sections[i];
  if (location.hash !== hash) history.pushState(null, "", hash);
  switchTo(id);
}
window.addEventListener("hashchange", () => {
  const tabFocused = $("tabs").contains(document.activeElement);
  switchTo(sectionFromUrl());
  if (tabFocused) $(`tab-${section}`).focus({preventScroll:true});
});
sections.forEach(([id], i) => {
  const tab = $(`tab-${id}`);
  tab.onclick = () => selectTab(i);
  tab.onkeydown = e => {
    const next = ({ ArrowLeft: (i + 3) % 4, ArrowRight: (i + 1) % 4, Home: 0, End: 3 })[e.key];
    if (next !== undefined) { e.preventDefault(); selectTab(next); $(`tab-${sections[next][0]}`).focus(); }
  };
});

function settings() {
  const o = opt();
  let html = "";
  if (section === "song") {
    html += `<label>Import MIDI reference<input id="midi-file" type="file" accept=".mid,.midi,audio/midi,audio/x-midi"></label>
      <label>Import vocal take<input id="vocal-file" type="file" accept="audio/*,.wav,.mp3,.m4a,.aif,.aiff"></label>
      <label class="click-option"><input id="song-visual" type="checkbox"${songChoice.visual?" checked":""}>Visual metronome</label>
      <label class="click-option"><input id="song-click" type="checkbox"${songChoice.click?" checked":""}>Audible metronome</label>`;
    if (songFile) {
      const last=songFile.bars.length;
      html += `<p class="hint song-filename">${escapeText(songFile.filename)} · ${last} bars</p>` +
        select("song-track","Reference track",indexed(songFile.tracks.map(t=>escapeText(t.label))),songChoice.track) +
        `<div class="field-pair">${["from","to"].map((key,i)=>`<label>${i ? "End bar" : "Start bar"}<input type="number" min="1" max="${last}" id="song-${key}" value="${songChoice[key] ?? ""}"></label>`).join("")}</div>` +
        select("song-transpose","Transpose target", Array.from({length:49},(_,i)=>[i-24,i===24?"Original pitch":`${i>24?"+":""}${i-24} semitones`]),songChoice.transpose) +
        select("song-speed","Practice speed",[50,75,90,100,110,125].map(v=>[v,`${v}%`]),songChoice.speed) +
        `<label class="click-option"><input id="song-loop" type="checkbox"${songChoice.loop?" checked":""}>Loop phrase playback</label>
        <button id="remove-midi" class="small">Remove MIDI</button><p class="hint">Audition a track and choose the bars to practice. A vocal take needs a single-note reference.</p>`;
      $("settings").innerHTML=html; return;
    }
  }
  if (section === "warm") html += select("warmup", "Vocal exercise", indexed(warmups.map(w => w[0])), o.warmup) +
    select("warmPattern", "Piano pattern", [...indexed(warmPatterns.map(p => p[0])), [-1,"Free time · starting Do only"]], o.warmPattern);
  if (section === "technique") html += select("preset", "Pattern", indexed(techniques.map(t => t[0])), o.preset);
  if (section === "ear") {
    html += select("order", "Practice order", [["chart", "Chart order"], ["shuffle", "Shuffle deck"]], o.order) +
      select("card", "Phrase", cards.map((c, i) => [i, `${String(c + 1).padStart(2, "0")} · ${earNotes(c).map(degree).join(" ")}`]), cardPos) +
      `<div class="pager"><button class="small" id="back" aria-label="Previous phrase">←</button><span>${cardPos + 1} of 27</span><button class="small" id="next" aria-label="Next phrase">→</button></div>`;
  }
  if (isGraded()) html += select("display", "Read as", [["solfege", "Solfège"], ["staff", "Treble staff"]], o.display);
  html += `<div class="field-pair">${select("key", warmRun ? "Starting Do" : "Root / Do", indexed(keys), o.key)}${select("octave", "Octave", [1,2,3,4,5].map(v => [v,v]), o.octave)}</div>`;
  if (warmRun) {
    html += select("beatsPerNote", "Note hold", [[1,"1 beat per note"],[2,"2 beats per note"]], o.beatsPerNote) +
      select("route", "Root route", [["one","Start → end"],["back","Start → end → start"],["past","Turn → pass start → finish"]], o.route) +
      select("endRoot", o.route === "one" ? "Ending root" : "Turning root", rootChoices, o.endRoot);
    if (o.route === "past") html += select("finishRoot","Finishing root",rootChoices,o.finishRoot);
  } else html += select("instrument", "Reference sound", [["piano", "Grand piano"], ["tone", "Simple tone"]], referenceSound);
  if (isGraded() || warmRun || section==="song") html += select("bpm", "Tempo", [48,60,72,80,90,100,120].map(v => [v, `${v} BPM`]), o.bpm);
  if (section === "technique") html += select("mode", "Reference", [["phrase", "Full phrase"], ["root", "Do only"]], o.mode);
  if (isGraded() || warmRun) html += `<label class="click-option"><input id="click-track" type="checkbox"${clickEnabled ? " checked" : ""}>${warmRun ? "Audible count-in" : "Audible metronome"}</label>`;
  html += `<p class="hint">${warmRun ? "These pitches set Do for each repetition, not the highest note you’ll sing. The piano moves one semitone between keys." : section === "ear" ? "Only Do plays before you sing, even if the first note is Re or Mi." : section === "technique" ? "One note per beat. Minor patterns begin on La, below the selected Do." : "Choose a comfortable register. The section timer works without the microphone."}</p>`;
  $("settings").innerHTML = html;
}
function changeSetting(id, value) {
  discard();
  if (id === "card") cardPos = Number(value);
  else {
    opt()[id] = typeof opt()[id] === "number" ? Number(value) : value;
    if (id === "warmup" && warmups[opt().warmup][2] !== undefined) opt().warmPattern = warmups[opt().warmup][2];
    if (id === "order") { cards = deck(value === "shuffle"); cardPos = 0; }
  }
  draw(); $(id)?.focus();
}
$("settings").onchange = e => {
  const {id,value}=e.target;
  if (id === "midi-file" || id === "vocal-file") {
    const file=e.target.files[0]; if (file) loadSongFile(file,id === "midi-file");
  } else if (id === "song-visual") {
    songChoice.visual=e.target.checked; $("beat-guide").hidden=!songChoice.visual;
  } else if (id === "song-click") {
    songChoice.click=e.target.checked;
    if (songClickBus) songClickBus.gain.setTargetAtTime(songChoice.click?1:0,ctx.currentTime,.005);
  } else if (id === "song-loop") {generation++; stopSound();songChoice.loop=e.target.checked; controls();}
  else if (id.startsWith("song-")) {
    const key=id.slice(5);
    discard(); songRetry=null;
    if (key === "track") Object.assign(songChoice,chooseTrack(songFile,Number(value)));
    else songChoice[key]=value === "" ? null : Number(value);
    draw(); $(id)?.focus();
  } else if (id === "click-track") clickEnabled = e.target.checked;
  else if (e.target.id === "instrument") { generation++; stopSound(); referenceSound = e.target.value; controls(); }
  else if (e.target.matches("select")) changeSetting(e.target.id, e.target.value);
};
$("settings").onclick = e => {
  const id = e.target.closest("button")?.id;
  if (id === "remove-midi") {discard(); songFile=null; songRetry=null; draw(); return;}
  if (id === "next" || id === "back") {
    stepCard(id === "next" ? 1 : -1); $(id).focus();
  }
};
function stepCard(step) {
  discard(); cardPos = (cardPos + step + cards.length) % cards.length; draw();
}
async function loadSongFile(file,isMidi) {
  const gen=++generation;
  const reviewWasHidden=$("review").hidden; $("review").hidden=true;
  stopSound(); phase="import"; controls(); say(isMidi?"Reading MIDI tracks…":"Reading vocal recording on this device…");
  try {
    if (isMidi) {
      const parsed=await importMidi(file);
      if (gen!==generation) return;
      const selected=initialTrack(parsed);
      discard(); songRetry=null; songFile={...parsed,filename:file.name};
      Object.assign(songChoice,selected,{speed:100,transpose:0,loop:false});
    } else {
      const {importVocal}=await import("./song-clip.js");
      const clip=await importVocal(file);
      if (gen!==generation) return;
      if (!await installClip(clip,file.name,gen)) return;
    }
    draw(); say(isMidi?"MIDI ready. Audition the selected track before singing.":"Vocal ready. Select the matching excerpt, then press Review selected excerpt.");
  } catch (e) {
    if (gen!==generation) return;
    phase="idle"; $("review").hidden=reviewWasHidden; draw(); say(e.message || "Import failed. Choose a supported local file.",true);
  }
}
async function installClip(clip,label,gen) {
  const {showWaveform}=await import("./song-clip.js");
  if (gen!==generation) return false;
  clip.start=0; clip.end=Math.min(clip.duration,melody?.duration ?? songPhraseLimit,songPhraseLimit);
  const host=document.createElement("div");
  const wave=await showWaveform(host,clip,(start,end)=>{
    if (clip!==vocalClip || phase!=="idle") return;
    discard(); clip.start=start; clip.end=end; syncClip(); controls();
  });
  if (gen!==generation) {wave.destroy();return false;}
  discard(); clipWave?.destroy(); clipWave=wave; vocalClip=clip;
  $("clip-wave").replaceChildren(host); $("clip-name").textContent=label;
  $("clip-fit").checked=false; syncClip();
  return true;
}
function syncClip() {
  for (const key of ["start","end"]) {
    const el=$(`clip-${key}`); el.value=Number(vocalClip[key].toFixed(3)); el.max=vocalClip.duration;
  }
}
function clipBounds() {
  const start=$("clip-start").valueAsNumber, end=$("clip-end").valueAsNumber;
  if (!(start>=0 && end>start && end<=vocalClip.duration+.001 && end-start<=songPhraseLimit+.001))
    throw new Error("Choose a vocal excerpt inside the recording, longer than zero and at most 120 seconds.");
  return {start,end:Math.min(end,vocalClip.duration)};
}
for (const id of ["clip-start","clip-end"]) $(id).onchange=()=>{
  try {
    const {start,end}=clipBounds(); discard(); Object.assign(vocalClip,{start,end}); clipWave.set(start,end); controls();
  } catch (e) {say(e.message,true);}
};
$("clip-fit").onchange=()=>{discard();controls();};
$("play-clip").onclick=()=>play("excerpt");
$("remove-clip").onclick=()=>{discard();clipWave.destroy();clipWave=null;vocalClip=null;draw();};
$("last-retry").onclick=()=>{
  if (!songRetry) return;
  discard(); session=songRetry.session; lastTake=songRetry.take; finishReview();
};
$("review-clip").onclick=()=>{
  try {
    const {start,end}=clipBounds(), {samples,rate}=vocalClip;
    const clip=samples.subarray(Math.round(start*rate),Math.round(end*rate));
    if (!clip.length) throw new Error("The selected excerpt contains no samples.");
    discard();
    session={beat:melody?.beat ?? .75,root:melody?.notes[0]?.midi ?? root(),offsets:[],song:melody,imported:true,fit:!!melody && $("clip-fit").checked};
    lastTake={samples:clip,rate}; finishReview();
  } catch (e) {say(e.message || "Could not review this excerpt.",true);}
};
function draw() {
  const o = opt();
  warmRun = section === "warm" && o.warmPattern >= 0 ? warmupPlan(root(),o.endRoot,o.finishRoot,o.route,warmPatterns[o.warmPattern],o.bpm,o.beatsPerNote) : null;
  melody = section === "song" && songFile ? songPhrase(songFile,songChoice) : null;
  $("beat-guide").hidden=section==="song" && !songChoice.visual;
  if (phase==="idle" && !playing) paintMeter(-1,"",melody?.pulses?.[0].count ?? 4,0);
  const n = sections.findIndex(s => s[0] === section);
  sections.forEach(([id]) => { const t = $(`tab-${id}`); t.setAttribute("aria-selected", String(id === section)); t.tabIndex = id === section ? 0 : -1; });
  $("section").setAttribute("aria-labelledby", `tab-${section}`);
  $("kicker").textContent = `Section 0${n + 1} / 04`;
  $("chapter-title").textContent = section === "ear" ? "Ear training & sight singing" : sections[n][1];
  $("grade-mode").textContent = melody ? "MIDI reference" : isGraded() ? "After-take feedback" : warmRun ? "Optional note check" : "Ungraded";
  let title, copy;
  if (section === "warm") [title, copy] = warmups[opt().warmup];
  if (section === "song") [title, copy] = melody ? ["Melody practice","Audition the selected bars, then record a phrase or compare a matching excerpt from your own vocal."] :
    ["Song passage","Import a MIDI melody to practice against a score, or record or import a solo vocal for a free-time listen-back."];
  if (section === "technique") [title, copy] = [techniques[opt().preset][0], seq().includes(null) ? "Count one silent beat wherever you see Rest, then sing the repeated note. The metronome keeps counting." : "Listen to the reference, use the four-beat count-in, then sing one note on each highlighted beat."];
  if (section === "ear") [title, copy] = [`Phrase ${String(cards[cardPos] + 1).padStart(2, "0")}`, "Hear Do on count-in beat 1. Imagine the phrase on 2–3–4, then sing one note per beat starting on the next 1."];
  $("exercise-name").textContent = title; $("instruction").textContent = copy;
  $("score").innerHTML = melody ? pianoRoll(melody) : warmRun ? (warmRun.error ? `<p>${warmRun.error}</p>` :
    `<span class="eyebrow">Piano accompaniment · ${name(root())} → ${name(o.endRoot)}${o.route === "one" ? "" : ` → ${name(warmRun.roots.at(-1))}`}</span>
    <ol class="chips">${warmRun.pattern.map((n,i)=>`<li data-slot="${i}">${degree(n)}</li>`).join("")}</ol>
    <p class="hint">${warmRun.roots.length} ${warmRun.roots.length === 1 ? "pass" : "passes"} · ${fmt(Math.ceil(warmRun.duration)*1000)} · sung range ${name(warmRun.low)}–${name(warmRun.high)}. ${warmRun.beatsPerNote === 2 ? "Two beats per note. Hold the final note through the current chord on its second beat, then hear the new chord and breathe for one beat." : "One beat per note. Between keys: old chord, new chord, breathe — one beat each."}</p>`) : isGraded() ? (opt().display === "staff" ? staff(root(), seq()) :
    `<span class="eyebrow">Sing in order · Do = ${name(root())}</span><ol class="chips">${seq().map((s, i) => s === null ? `<li data-slot="${i}" class="rest" title="One beat of rest">Rest</li>` : `<li data-slot="${i}" title="${name(root() + s)}">${degree(s)}${s >= 12 ? "↑" : ""}${s < 0 ? "↓" : ""}</li>`).join("")}</ol>`) :
    `<div class="open-score"><div><span class="eyebrow">Reference tone</span><strong>Do · ${name(root())}</strong></div><svg viewBox="0 0 200 50" fill="none" stroke="currentColor" aria-hidden="true"><path d="M0 25h23c5 0 7-20 12-20s8 40 14 40 8-36 14-36 8 31 14 31 7-24 13-24 7 15 13 15 7-9 13-9 7 3 14 3h70" stroke-width="2.6"/><path d="M0 25h200" opacity=".28" stroke-dasharray="2 4"/></svg></div>`;
  $("take-hint").textContent = warmRun ? (warmRun.duration > warmTakeLimit ? "This route is over 8 minutes. Play it without recording, or shorten the route to record a take." : "Play without a microphone, or wear headphones and start a take to sing with the piano after the count-in. Use Done to finish early. Only your mic is recorded.") : isGraded() ? "The optional metronome clicks through the count-in and singing beats. Headphones keep the clicks out of your microphone." : "Play Do to practice without recording, or start a take for a private listen-back (up to 2 minutes).";
  settings(); controls(); updateTimer();
  if (melody && !melody.error) $("take-hint").textContent=`Hear the first note on 1, count ${melody.pulses[0].count} beats, then follow the line through the phrase. Dark grid lines mark bars; light lines mark beats. Use headphones with the click.`;
}
function controls() {
  const busy = phase !== "idle";
  $("settings").querySelectorAll("button,select,input").forEach(el => { el.disabled = busy; });
  $("begin").hidden = $("preview").hidden = busy; $("cancel").hidden = !busy;
  $("preview").disabled = !!warmRun?.error || !!melody?.error;
  $("begin").disabled = $("preview").disabled || !!melody?.ungradable || warmRun?.duration > warmTakeLimit;
  $("song-clip").hidden=section!=="song" || !vocalClip || busy;
  $("review-clip").disabled=!!melody?.error || !!melody?.ungradable;
  $("clip-fit").disabled=!melody;
  $("last-retry").hidden=!songRetry;
  $("play-clip").textContent=playing==="excerpt" ? "Stop excerpt" : "Play vocal excerpt";
  $("cancel").textContent=phase==="import"?"Cancel import":"Cancel take";
  $("done").hidden = !["sing", "ready"].includes(phase);
  $("open-log").disabled = busy;
  $("preview").innerHTML = icon("play") + (playing === "preview" ? "Stop playback" : melody ? "Play MIDI phrase" : warmRun ? "Play warm-up" : section === "technique" && opt().mode === "phrase" ? "Play phrase" : "Play Do");
  if ($("correct")) $("correct").textContent = playing === "correct" ? "Stop reference" : "Play correct phrase";
  if ($("listen")) $("listen").textContent = playing === "listen" ? "Stop my take" : "Play my take";
}
function playReference(notes = reference(section, opt().mode, seq()), forTake = false) {
  const beat = 60 / opt().bpm, start = ctx.currentTime + .045;
  const end = tones(root(), notes, beat, start, sound());
  // An odd number of beats ends at the right edge. Let the needle travel home in silence.
  const home = end + (notes.length % 2) * beat;
  const timing = { end, home, renderHome: null };
  function paintReference() {
    const now = timing.renderHome === null ? heardTime() : home + ctx.currentTime - timing.renderHome;
    if (forTake && session && cueTime() >= session.count) { paintCue(); return; }
    if (now < home) paintMeter((now - start) / beat, now < end ? "Listen" : "Return");
    else if (forTake) paintMeter(-1, "Ready");
    else { clearCue(); return; }
    cueFrame = requestAnimationFrame(paintReference);
  }
  paintReference();
  return timing;
}
function playMelody(phrase,start) {
  for (const n of phrase.notes) tones(n.midi,[0],n.duration,start+n.start,"piano",undefined,Infinity,phrase.ungradable ? .55 : 1,.98);
  scheduleSongClicks(phrase,start);
  return start+phrase.duration;
}
function scheduleSongClicks(phrase,start,limit=Infinity) {
  // Keep the click on its own output so it can be muted mid-preview without restarting the phrase.
  if (!songClickBus) {
    songClickBus=ctx.createGain(); songClickBus.gain.value=songChoice.click?1:0;
    songClickBus.connect(ctx.destination);
  }
  metronomeAt(start,phrase.pulses.filter(p=>p.time<limit).map(p=>p.time),songClickBus);
}
function paintSong(phrase,elapsed,label,beatOffset=0) {
  const cursor=$("midi-cursor");
  cursor.setAttribute("visibility","visible");
  cursor.setAttribute("transform",`translate(${4+440*Math.max(0,Math.min(1,elapsed/phrase.duration))} 0)`);
  const frame=songBeatAt(phrase,elapsed);
  const text=frame ? `Bar ${frame.pulse.bar} · Beat ${frame.pulse.number} of ${frame.pulse.count}` : elapsed<0 ? "Ready" : "Phrase complete";
  if ($("midi-position").textContent!==text) $("midi-position").textContent=text;
  if (frame && songChoice.visual) paintMeter(beatOffset+frame.phase,label,frame.pulse.count,frame.pulse.number);
  else if (lastPulse) paintMeter();
}
function animateSongPlayback(phrase) {
  function frame() {
    const now=heardTime();
    if (nextMelodyStart!==null && now>=nextMelodyStart) { melodyStart=nextMelodyStart;nextMelodyStart=null; }
    paintSong(phrase,now-melodyStart,"Listen");
    cueFrame=requestAnimationFrame(frame);
  }
  frame();
}
async function play(which) {
  const same = playing === which;
  const gen = ++generation; stopSound(); controls();
  if (same) return;
  try {
    ctx = await audio(); if (gen !== generation) return;
    if (which !== "listen" && which !== "excerpt") await prepareSound(sound());
    if (gen !== generation) return;
    playing = which;
    if (which === "excerpt") {
      const {start,end}=clipBounds(), {samples,rate}=vocalClip;
      playbackEnd=replay(samples.subarray(Math.round(start*rate),Math.round(end*rate)),rate,ctx.currentTime+.045,!!melody && songChoice.loop);
    } else if (which === "listen") {
      const start = ctx.currentTime + .045;
      playbackEnd = replay(lastTake.samples, lastTake.rate, start);
      if (lastTake.target) {
        melodyStart=start;
        scheduleSongClicks(lastTake.target,start,playbackEnd-start);
        animateSongPlayback(lastTake.target);
      }
      if (lastTake.warmup) {
        replayPiano = ctx.createGain();
        replayPiano.gain.value = $("listen-piano").checked ? 1 : 0;
        replayPiano.connect(ctx.destination);
        const w = lastTake.warmup;
        accompany(w, start, replayPiano, playbackEnd);
      }
    } else if (melody) {
      melodyStart=ctx.currentTime+.045;
      const phrase=which==="correct" ? lastTake.target : melody;
      playbackEnd=playMelody(phrase,melodyStart);
      animateSongPlayback(phrase);
    } else if (which === "preview" && warmRun) {
      const cue = ctx.currentTime + .045, start = cue + 2 * warmRun.beat;
      pianoChord(warmRun.start, warmRun.beat, cue);
      playbackEnd = accompany(warmRun, start);
      function paintWarmPreview() {
        const now = heardTime();
        if (now >= playbackEnd) return;
        paintMeter((now - (now < start ? cue : start)) / warmRun.beat, now < start ? "Get ready" : "Play along");
        warmProgress(warmRun, now - start);
        cueFrame = requestAnimationFrame(paintWarmPreview);
      }
      paintWarmPreview();
    } else playbackEnd = playReference(which === "correct" ? seq() : undefined).home;
    controls();
  } catch (e) { if (gen === generation) { stopSound(); controls(); say(e.message || "Playback failed.", true); } }
}
$("preview").onclick = () => play("preview");
function fail(e) {
  discard(); controls();
  say(({ NotAllowedError: "Microphone access was not allowed. Enable it in this site’s browser settings and try again. Tone playback still works.", NotFoundError: "No microphone found. Connect an input device and try again.", NotReadableError: "The microphone is busy or unavailable. Check your input device and try again." })[e.name] || e.message || "Audio is unavailable. Try again in your browser.", true);
}
function highlight(index) {
  $("score").querySelectorAll("[data-slot]").forEach(el => el.classList.toggle("beating", Number(el.dataset.slot) === index));
}
function clearCue() {
  cancelAnimationFrame(cueFrame); cueFrame = 0; paintMeter(-1,"",melody?.pulses?.[0].count ?? 4,0);
}
function paintMeter(elapsed = -1, label = "", size = 4, number) {
  const { count:fourCount, position } = metronomeFrame(elapsed);
  const count=number ?? fourCount, row=$("beat-guide").querySelector(".beat-count");
  if (size!==meterSize) {
    row.replaceChildren(...Array.from({length:size>8?1:size},(_,i)=>{
      const el=document.createElement("span"); el.textContent=i+1; return el;
    }));
    meterSize=size; lastPulse=-1;
  }
  const caption = label ? `Visual metronome · ${label}` : "Visual metronome";
  if ($("beat-caption").textContent !== caption) $("beat-caption").textContent = caption;
  $("beat-needle").style.transform = `translateX(${position * 100}%)`;
  if (count !== lastPulse) {
    lastPulse = count;
    if (size>8) {
      row.firstChild.textContent=`${count || "–"}/${size}`; row.firstChild.classList.toggle("on",count>0);
    } else Array.from(row.children).forEach((el, i) => el.classList.toggle("on", i + 1 === count));
  }
}
function tick() {
  updateTimer();
  if (playing === "listen") {
    const duration = lastTake.samples.length / lastTake.rate;
    movePlayhead((heardTime() - playbackEnd + duration) / duration);
  }
  if (playing==="preview" && melody && songChoice.loop && ctx.currentTime+.1>=playbackEnd) {
    nextMelodyStart=Math.max(playbackEnd,ctx.currentTime);
    playbackEnd=playMelody(melody,nextMelodyStart);
  } else if (playing && heardTime() >= playbackEnd) { stopSound(); controls(); }
}
function warmProgress(plan, elapsed) {
  const i = Math.floor(elapsed / plan.beat);
  if (i >= plan.totalBeats) return;
  const pass = Math.max(0,plan.passStarts.findLastIndex(b => b <= i)), beatInPass = i - plan.passStarts[pass];
  const slot = Math.floor(beatInPass / plan.beatsPerNote);
  const singing = slot >= 0 && slot < plan.pattern.length;
  const oldChord = pass < plan.roots.length - 1 && beatInPass === plan.oldChordBeat;
  const text = i < 0 ? (i < -1 ? `Starting chord · ${name(plan.start)}` : "Breathe · sing on the next beat") :
    singing ? `Key ${pass+1} of ${plan.roots.length} · Do ${name(plan.roots[pass])} · ${degree(plan.pattern[slot])}${oldChord ? " · Hold through chord" : ""}` :
    oldChord ? `Current chord · ${name(plan.roots[pass])}` :
    beatInPass === plan.oldChordBeat + 1 ? `Next chord · ${name(plan.roots[pass+1])}` : `Breathe · next Do ${name(plan.roots[pass+1])}`;
  if ($("live-beat").textContent !== text) {
    $("live-beat").textContent = text; highlight(singing ? slot : -1);
  }
}
function cueTime() {
  // With no audible clicks there is no output device to wait for. Use the same
  // render clock as the capture worklet. Otherwise keep visuals with the speakers.
  return warmRun || (isGraded() && clickEnabled) || (section==="song" && songChoice.click) ? heardTime() : ctx.currentTime;
}
function paintCue() {
  if (!session || phase === "ready" || phase === "finishing") return;
  const { count, start, beat, offsets, countBeats } = session, now = cueTime();
  const next = now < start ? "count" : "sing";
  if (next !== phase) {
    phase = next;
    say(next === "count" ? `Count ${countBeats} beats. Start singing on the next 1.` : "Recording · sing now."); controls();
    if (next === "sing") session.visualCueSeconds = Math.max(0, ctx.currentTime - start);
    if (next === "sing") $("done").focus({ preventScroll: true });
  }
  const i = Math.floor((now - start) / beat);
  const text = phase === "sing"
    ? (isGraded() ? (i < offsets.length ? `Beat ${i + 1} of ${offsets.length}${offsets[i] === null ? " · Rest" : ""}` : "Phrase complete · press Done") : fmt((now - start) * 1000))
    : now < count ? "Count-in starting…" : `Count in · ${Math.floor((now - count) / beat) + 1} of ${countBeats}`;
  if (phase === "sing" && session.song) {
    const elapsed=now-start, index=session.song.notes.findIndex(n=>elapsed>=n.start && elapsed<n.start+n.duration);
    const label=elapsed>=session.song.duration ? "Phrase complete · press Done" : index<0 ? "Rest" : `Note ${index+1} of ${session.song.notes.length}`;
    if ($("live-beat").textContent!==label) $("live-beat").textContent=label;
  } else if (phase === "sing" && session.warmup) warmProgress(session.warmup, now - start);
  else if ($("live-beat").textContent !== text) {
    $("live-beat").textContent = text;
    if (phase === "sing") highlight(i);
  }
  if (next==="sing" && session.song) paintSong(session.song,now-start,"Sing",countBeats);
  else if (next==="count") paintMeter((now-count)/beat,"Count in",countBeats,now<count?0:Math.min(countBeats,1+Math.floor((now-count)/beat)));
  else if (session.warmup || section==="song" || (isGraded() && i < offsets.length)) paintMeter((now-count)/beat,"Sing");
  else if (lastPulse) paintMeter();
  cueFrame = requestAnimationFrame(paintCue);
}
async function begin() {
  discard(); const gen = generation;
  const notes = warmRun ? [] : melody ? [0] : reference(section, opt().mode, seq());
  phase = "reference"; controls(); $("cancel").focus({ preventScroll: true });
  say(warmRun ? "Preparing the piano." : notes.length > 1 ? "Listen to the reference phrase." : melody ? "Starting pitch on count-in beat 1." : "Do will sound on count-in beat 1.");
  let mic;
  try {
    ctx = await audio(); if (gen !== generation) return;
    // Opening the microphone can switch the device's audio route. Finish the
    // reference in playback-only mode, just like Play phrase, before that switch.
    if (warmRun && warmRun.duration * ctx.sampleRate > 24000000) throw new Error("This route is too long to record at this device’s sample rate. Shorten it or use Play warm-up without recording.");
    await prepareSound(sound()); if (gen !== generation) return;
    let timing;
    if (notes.length > 1) {
      timing = playReference(notes, true);
      while (gen === generation && heardTime() < timing.end) {
        if (ctx.state !== "running") throw new Error("Reference playback was interrupted. Start the take again.");
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      if (gen !== generation) return;
      timing.renderHome = timing.home + Math.max(0, ctx.currentTime - heardTime());
    }
    phase = "permission"; say("Opening microphone. The count-in starts when it’s ready.");
    micRequest = new AbortController();
    mic = await microphone(micRequest.signal);
    if (gen === generation && ctx.state !== "running") await ctx.resume();
    if (gen !== generation) { mic.release(); return; }
    const beat = melody?.beat ?? 60 / opt().bpm, offsets = seq();
    const count = timing ? Math.max(ctx.currentTime + .045, timing.renderHome - Math.max(0, ctx.currentTime - cueTime())) : ctx.currentTime + .12;
    const countBeats=melody?.pulses[0].count ?? 4;
    const start = count + beat * countBeats;
    if (notes.length === 1) tones(melody?.notes[0]?.midi ?? root(), notes, beat, count, sound());
    if (isGraded() && clickEnabled) metronome(count, beat, 4 + offsets.length);
    if (section==="song" && songChoice.click) {
      metronome(count,beat,countBeats+(melody?0:Math.ceil(120/beat)));
      if (melody) scheduleSongClicks(melody,start);
    }
    if (warmRun) {
      if (clickEnabled) metronome(count, beat, 4);
      pianoChord(warmRun.start, beat, start - 2*beat);
      accompany(warmRun, start);
    }
    session = { count, start, beat, countBeats, offsets, rate: ctx.sampleRate, root: melody?.notes[0]?.midi ?? root(), warmup: warmRun, song:melody };
    const limit = melody ? melody.duration+.65 : warmRun ? warmRun.duration : isGraded() ? (offsets.length + 1) * beat : 120;
    recording = capture(mic, start, limit, samples => {
      if (gen !== generation) return;
      recording = null; micRequest = null; lastTake = { samples, rate: session.rate, warmup: session.warmup };
      if (section==="song") stopSound(); else clearCue();
      if (phase === "finishing") finishReview();
      else {
        phase = "ready"; controls(); highlight(-1); $("live-beat").textContent = "";
        say("Recording stopped. Press Done to review your take."); $("done").focus({ preventScroll: true });
      }
    }, e => { if (gen === generation) fail(e); });
    if (!timing) cueFrame = requestAnimationFrame(paintCue);
  } catch (e) { mic?.release(); if (gen === generation) fail(e); }
}
$("begin").onclick = begin;
$("cancel").onclick = () => { discard(); draw(); say("Take cancelled. Nothing was saved."); $("begin").focus(); };
$("done").onclick = () => {
  if (phase === "ready") finishReview();
  else if (phase === "sing") { phase = "finishing"; clearCue(); stopSound(); controls(); say("Preparing your take…"); recording.finish(); }
};
function feedbackRow({ offset, cents, reason }, i, root, bar) {
  if (offset === null) return `<tr><td>${i + 1}</td><td>Rest</td><td>—</td><td colspan="2">${mark("Not graded", "neutral")}</td></tr>`;
  const target = root + offset, status = verdict(cents), delta = semitonesAway(cents);
  const unit = delta % 12 === 0 ? "octave" : "semitone";
  const distance = Math.abs(unit === "octave" ? delta / 12 : delta);
  const difference = cents === null ? reason : delta
    ? `${distance} ${unit}${distance === 1 ? "" : "s"} ${delta < 0 ? "lower" : "higher"}`
    : `${cents > 0 ? "+" : ""}${cents} ¢`;
  return `<tr><td>${i + 1}${bar ? ` · bar ${bar}` : ""}</td><td>${bar ? "" : `${degree(offset)} · `}${name(target)}</td><td>${cents === null ? "—" : name(target + delta)}</td><td>${mark(status,pitchTone(cents))}</td><td class="result-ink tone-${directionTone(cents)}">${difference}</td></tr>`;
}
function enablePitchyTrial(panel, samples, rate, s, baseline) {
  const body = panel.querySelector(".comparison-body");
  let pending = false;
  panel.ontoggle = async () => {
    if (!panel.open || pending || body.querySelector("table")) return;
    pending = true;
    body.textContent = "Comparing this take on your device…";
    try {
      const { comparePitchy } = await import("./pitchy-trial.js");
      if (!panel.open || !panel.isConnected) return;
      const other = comparePitchy(samples, rate, s.beat, s.root, s.offsets, baseline.entrySeconds);
      const show = ({ offset, cents, reason }) => cents === null ? `${mark("Unscored","neutral")} · ${reason}` :
        `${name(s.root + offset + semitonesAway(cents))} · <span class="result-ink tone-${directionTone(cents)}">${cents > 0 ? "+" : ""}${cents} ¢</span> · ${mark(verdict(cents),pitchTone(cents))}`;
      const rows = baseline.notes.map((n,i) => n.offset === null ? `<tr><td>${i+1}</td><td>Rest</td><td colspan="2">${mark("Not graded","neutral")}</td></tr>` :
        `<tr><td>${i+1}</td><td>${degree(n.offset)} · ${name(s.root+n.offset)}</td><td>${show(n)}</td><td>${show(other[i])}</td></tr>`);
      body.innerHTML = `<p class="hint">Same recording, beat windows, and tuning tolerance. Cents are relative to the target, not the detected note. Only YIN is used for the timeline and practice log.</p>
        <div class="tablewrap"><table aria-label="YIN and Pitchy comparison"><thead><tr><th>Beat</th><th>Target</th><th>YIN</th><th>Pitchy</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
    } catch (e) {
      body.textContent = `Pitchy comparison unavailable: ${e.message || "could not analyze the take"}. Close and reopen to retry. Your YIN review is unchanged.`;
    } finally { pending = false; }
  };
}
function warmNoteCheck(samples, rate, plan) {
  const passes = plan.passStarts.flatMap((on,i) => Math.round(on * plan.beat * rate) < samples.length ? [[i,`Pass ${i+1} · Do ${name(plan.roots[i])}`]] : []);
  const panel = $("warm-check");
  panel.innerHTML = `<summary>Check sustained notes</summary><p class="hint">Only the steady middle of each sung note is checked, against Do in that key. Glides, trills and straw sounds may not yield a clear pitch. Use headphones to keep guide notes out of the microphone. This check is not added to your practice log.</p>
    ${select("check-pass","Recorded key",passes,0)}<div class="tablewrap" id="warm-check-result"></div>`;
  function showPass() {
    const pass = Number($("check-pass").value), root = plan.roots[pass];
    const start = plan.passStarts[pass], frame = beat => Math.round(beat * plan.beat * rate);
    const offsets = plan.pattern.filter((_,i) => frame(start+i*plan.beatsPerNote) < samples.length);
    const audio = samples.subarray(frame(start),frame(start+offsets.length*plan.beatsPerNote));
    const { notes } = gradeTake(audio,rate,plan.beat*plan.beatsPerNote,root,offsets,false,{ fixedEntry:0 });
    $("warm-check-result").innerHTML = `<table aria-label="Sustained notes in selected key"><thead><tr><th>Note</th><th>Target</th><th>Detected</th><th>Pitch</th><th>Difference</th></tr></thead><tbody>${notes.map((n,i)=>feedbackRow(n,i,root)).join("")}</tbody></table>`;
  }
  panel.ontoggle = () => { if (panel.isConnected && panel.open && !$("warm-check-result").firstChild) showPass(); };
  $("check-pass").onchange = showPass;
}
function finishReview() {
  const s = session;
  phase = "idle"; session = null; stopSound(); controls(); highlight(-1); $("live-beat").textContent = "";
  const { samples, rate } = lastTake;
  if (!samples.length) { say("No audio was captured. Please try again.", true); return; }
  const graded = isGraded();
  if (s.song && !s.imported) {songRetry={session:s,take:lastTake}; $("last-retry").hidden=false;}
  const factor=s.fit ? samples.length/rate/s.song.duration : 1;
  const spans=s.song?.notes.map(n=>({...n,start:n.start*factor,duration:n.duration*factor}));
  if (s.song) lastTake.target={...s.song,duration:s.song.duration*factor,notes:spans,pulses:s.song.pulses.map(p=>({...p,time:p.time*factor}))};
  const analysis = gradeTake(samples, rate, s.beat, s.root, s.song ? s.song.notes.map(n=>n.midi-s.root) : s.offsets, true,{spans});
  let feedback = "<p>Listen back for the detail you worked on. This free-time take isn’t pitch graded.</p>", stored = true;
  if (graded || s.song) {
    const { notes: results, entrySeconds } = analysis;
    const targets = results.filter(r => r.offset !== null), measured = targets.filter(r => r.cents !== null);
    feedback = `<p><b>${measured.filter(r => verdict(r.cents) === "In tune").length} in tune</b> of ${measured.length} scored ${s.song?"notes":"beats"} · ${targets.length - measured.length} unscored</p>
      ${entrySeconds ? `<p class="hint">Timing adjustment: the first clear voice arrived about ${Math.round(entrySeconds * 1000)} ms after the cue. Pitch windows use that entry and keep the original tempo.</p>` : ""}
      ${s.song ? `<p class="hint">Compared with MIDI bars ${s.song.from}–${s.song.to}, ${s.fit ? "scaled to your selected excerpt length" : "at the selected practice speed"}. These windows follow the reference rhythm, not freely changing tempo. This song review is not saved to the practice log.</p>` : ""}
      <div class="tablewrap"><table aria-label="Pitch feedback by beat"><thead><tr><th>${s.song?"Note / bar":"Beat"}</th><th>Target</th><th>Detected</th><th>Pitch</th><th>Difference</th></tr></thead><tbody>${results.map((r, i) => feedbackRow(r, i, s.root,s.song?.notes[i].bar)).join("")}</tbody></table></div>
      ${!s.song && measured.some(r => verdict(r.cents) === "Different octave") ? '<p>If the detected notes are consistently an octave away, change <b>Octave</b> in Setup and play Do in your comfortable register.</p>' : ""}
      <p class="hint">Within ±${tolerance} cents counts as in tune (100 cents = one semitone). ${s.song ? "Very short or unclear notes may be unscored. Trim the vocal excerpt if its opening doesn’t match the selected bars." : "Each beat is sampled separately, not each syllable; holding a repeated note may fill two beats."} Timing and background sound can affect estimates.</p>`;
    if (graded) try { save(section, s.root, targets); } catch { stored = false; }
  }
  const comparison = graded ? '<details id="pitchy-trial"><summary>Compare with Pitchy</summary><div class="comparison-body"></div></details>' : "";
  const mix = s.warmup ? `<label class="playback-mix"><input id="listen-piano" type="checkbox" checked> Include piano on playback</label><p class="hint">Switch while listening to compare. Save WAV exports microphone audio only.</p>` : "";
  if (s.warmup) feedback = "<p>The timeline shows the recorded microphone signal, not the piano part.</p>";
  const nextTake = section === "ear" ? `<button id="next-take" class="primary">${cardPos === cards.length-1 ? "First phrase &amp; start take" : "Next phrase &amp; start take"}</button>` : "";
  const keepVocal=section==="song" && !s.imported && !vocalClip;
  $("review").innerHTML = `<p class="eyebrow">Take review</p><h3 class="review-title" tabindex="-1">Listen back</h3><div class="take-buttons">${nextTake}<button id="listen" class="outline">Play my take</button>${graded || s.song ? '<button id="correct" class="outline">Play correct phrase</button>' : ""}${keepVocal ? '<button id="keep-vocal" class="outline">Use as vocal source</button>' : ""}<button id="save-wav" class="outline">Save WAV</button></div>${mix}${s.warmup ? '<details id="warm-check"></details>' : ""}${comparison}${timelineMarkup(analysis.timeline, s.visualCueSeconds)}${feedback}`;
  if (keepVocal) $("keep-vocal").onclick=async()=>{
    const gen=++generation; stopSound(); phase="import"; controls(); $("review").hidden=true;
    try {
      if (!await installClip({samples,rate,duration:samples.length/rate},"Recorded vocal",gen)) return;
      draw(); say("Vocal source ready. Select an excerpt or import a MIDI reference.");
    } catch (e) {
      if (gen===generation) {phase="idle";controls();$("review").hidden=false;say(e.message || "Could not open the recording.",true);}
    }
  };
  if (s.warmup) warmNoteCheck(samples,rate,s.warmup);
  if (nextTake) $("next-take").onclick = () => { stepCard(1); begin(); };
  if (s.warmup) $("listen-piano").onchange = e => {
    if (replayPiano) replayPiano.gain.setTargetAtTime(e.target.checked ? 1 : 0, ctx.currentTime, .01);
  };
  if (graded) enablePitchyTrial($("pitchy-trial"), samples, rate, s, analysis);
  $("review").hidden = false; $("listen").onclick = () => play("listen"); if (graded || s.song) $("correct").onclick = () => play("correct");
  $("save-wav").onclick = () => {
    const url = URL.createObjectURL(wav(samples, rate));
    const link = document.createElement("a");
    const pattern = section === "ear" ? chart[cards[cardPos]] : section === "technique" ? `pattern-${opt().preset + 1}` : s.song ? `bars-${s.song.from}-${s.song.to}` : "free";
    link.href = url; link.download = `pitchbook-${section}-${pattern}-${name(s.root)}${graded ? `-${opt().bpm}bpm` : ""}.wav`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  say(stored ? (graded ? "Take reviewed · results added to your practice log." : s.imported ? "Imported excerpt ready for review." : s.song ? "Recorded retry ready for review." : "Take ready · audio is available until you change exercises or start again.") : "Feedback is ready, but the practice log could not be saved in this browser.", !stored);
  $("review").querySelector("h3").focus();
}
const logDialog = $("log");
$("open-log").onclick = () => {
  stopSound(); controls(); logDialog.showModal(); renderLog($("log-body"), $("log-summary"));
};
$("close-log").onclick = () => logDialog.close();
// Older browsers don't implement the native closedby="any" backdrop behavior.
if (!("closedBy" in logDialog)) {
  let pressedOutside = false;
  function onBackdrop(event) {
    if (event.target !== logDialog) return false;
    const r = logDialog.getBoundingClientRect();
    return event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom;
  }
  logDialog.onpointerdown = e => { pressedOutside = onBackdrop(e); };
  logDialog.onpointercancel = () => { pressedOutside = false; };
  logDialog.onclick = e => { if (pressedOutside && onBackdrop(e)) logDialog.close(); pressedOutside = false; };
}
function leave() {
  const interrupted = phase !== "idle";
  discard(); draw(); if (interrupted) say("Take discarded when the page was interrupted. Start again when ready.");
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && phase !== "idle") leave();
  else if (document.hidden && melody && songChoice.loop) { generation++; stopSound(); controls(); }
});
window.addEventListener("pagehide", leave);
draw(); setInterval(tick, 60);
