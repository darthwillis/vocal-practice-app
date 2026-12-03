import test from "node:test";
import assert from "node:assert/strict";
import { techniques, chart, deck, hz, earNotes, reference, metronomeFrame } from "../site/music.js";
import { grade, gradeTake, verdict } from "../site/pitch.js";
import { comparePitchy } from "../site/pitchy-trial.js";
import { summarize } from "../site/log.js";
import { staff } from "../site/staff.js";
import { timelineMarkup } from "../site/timeline.js";

test("the eight teaching patterns preserve every beat, including repeated joins", () => {
  const a = "0,2,4,5,7,5,4,2,0", b = "0,4,7,4,0";
  const c = "-3,-1,0,2,4,2,0,-1,-3", d = "-3,0,4,0,-3";
  const up = "0,4,2,5,4,7,5,9,7,11,9,12,14,11,12";
  const down = "12,9,11,7,9,5,7,4,5,2,4,0,2,-1,0";
  assert.deepEqual(techniques.map(t => t[1].map(n => n === null ? "rest" : n).join(",")), [a,b,c,d,`${a},rest,${b},-1,-3,rest,${c},rest,${d}`,up,down,`${up},rest,${down}`]);
});
test("the needle lands at alternating ends on the beat and keeps time across the count-in", () => {
  assert.deepEqual(metronomeFrame(-.1), { count:0, position:0 });
  for (let beat = 0; beat < 10; beat++) {
    const hit = metronomeFrame(beat);
    assert.equal(hit.count, beat % 4 + 1);
    assert.ok(Math.abs(hit.position - beat % 2) < 1e-8);
    assert.ok(Math.abs(metronomeFrame(beat + .5).position - .5) < 1e-8);
    assert.ok(Math.abs(metronomeFrame(beat + .999).position - metronomeFrame(beat + 1.001).position) < 1e-8);
  }
});
test("staff spells minor and compound degrees across octaves and keeps rest slots", () => {
  const svg = staff(25,[-3,-1,0,2,4,null,12,14]); // D-flat major
  assert.match(svg,/Treble staff: B♭0, C1, D♭1, E♭1, F1, Rest, D♭2, E♭2/);
  assert.match(svg,/sounds 3 octaves lower/);
  assert.equal((staff(83,techniques[4][1]).match(/data-slot=/g) || []).length,33);
  assert.match(staff(83,[14]),/Treble staff: C♯7/);
});
test("pitch grading covers the new extreme registers at normal input rates", () => {
  for (const rate of [44100,48000]) for (const [root,offset] of [[24,-3],[83,14]]) {
    const [result] = grade(sing(rate,.5,[root+offset]),rate,.5,root,[offset]);
    assert.equal(verdict(result.cents),"In tune",`${rate} Hz, MIDI ${root+offset}: ${result.cents}`);
  }
});
test("chart and shuffled deck cover all 27 triples; starting reference is always Do", () => {
  assert.equal(chart.join(" "), "ddd ddr drd drr drm dmr ddm dmd dmm mmm mmd mdm mdd mrd mdr mmr mrm mrr rrr rrd rdr rdd rdm rmd rrm rmr rmm");
  assert.equal(new Set(chart).size, 27);
  assert.deepEqual(deck(true).sort((a,b) => a-b), deck(false));
  for (const i of deck(false)) assert.deepEqual(reference("ear", "phrase", earNotes(i)), [0]);
  assert.match(staff(71, [0,2,4]), /B4, C♯5, D♯5/);
});
function sing(rate, beat, actual, amplitude = .2) {
  return Float32Array.from({ length: Math.round(actual.length * beat * rate) }, (_, i) => {
    const note = actual[Math.min(actual.length - 1, Math.floor(i / (beat * rate)))];
    if (note === null) return 0;
    const phase = i / rate * 2 * Math.PI * hz(note);
    return amplitude * (.6 * Math.sin(phase) + .4 * Math.sin(2 * phase) + .2 * Math.sin(3 * phase));
  });
}
test("Pitchy compares the same delayed, quiet take without shifting missing notes or folding octaves", () => {
  for (const rate of [44100,48000]) {
    const beat = .75, offsets = [0,2,2,null,0];
    const phrase = sing(rate,beat,[48.38,null,62,null,47.6],.001);
    const audio = new Float32Array(phrase.length + Math.round(.49 * rate));
    audio.set(phrase, audio.length - phrase.length);
    const yin = gradeTake(audio,rate,beat,48,offsets);
    assert.ok(yin.entrySeconds > .4);
    const other = comparePitchy(audio,rate,beat,48,offsets,yin.entrySeconds);
    for (const notes of [yin.notes,other]) {
      [38,null,1200,null,-40].forEach((value,i) => {
        if (value === null) assert.equal(notes[i].cents,null);
        else assert.ok(notes[i].cents !== null && Math.abs(notes[i].cents-value) < 5);
      });
    }
    let seed = 43;
    const noise = Float32Array.from({ length: rate }, () => {seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 2**32 - .5;});
    assert.equal(comparePitchy(noise,rate,beat,48,[0],0)[0].cents,null);
  }
});
test("detuning sign, octave errors and repeat slots remain independent at common sample rates", () => {
  for (const rate of [44100,48000]) {
    const actual = [59.55,60.38, null, 64.05, 74];
    const got = grade(sing(rate,.5,actual), rate,.5,60,[0,0,2,4,2]);
    [-45,38,null,5,1200].forEach((expected, i) => {
      if (expected === null) assert.equal(got[i].cents, null);
      else assert.ok(Math.abs(got[i].cents - expected) <= 5, JSON.stringify(got));
    });
    assert.deepEqual(got.map(n => verdict(n.cents)), ["Flat","Sharp","Unscored","In tune","Different octave"]);
  }
});
test("silence, noise, unstable and missing windows never become fabricated correct notes", () => {
  const rate = 48000, beat = .5;
  for (const audio of [new Float32Array(rate), sing(rate, beat, [60,60],.00001), new Float32Array(0)]) {
    assert.ok(grade(audio,rate,beat,60,[0,0,0]).every(n => n.cents === null));
  }
  let seed = 43;
  const noise = Float32Array.from({length:rate}, () => {seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 2**32 - .5;});
  assert.ok(grade(noise,rate,beat,60,[0,0]).every(n => n.cents === null));
  const unstable = sing(rate,.25,[60,64]);
  assert.equal(grade(unstable,rate,beat,60,[0])[0].reason, "Pitch moved within beat");
  const early = grade(sing(rate,beat,[60]),rate,beat,60,[0,0,0]);
  assert.deepEqual(early.map(n => verdict(n.cents)), ["In tune","Unscored","Unscored"]);
});
test("low-gain voices with a strong overtone retain the fundamental, without forcing a target octave", () => {
  for (const rate of [44100,48000]) {
    for (const harmonic of [2,3]) {
      const midi = 48.32, f = hz(midi);
      const take = Float32Array.from({ length: rate / 2 }, (_, i) => {
        const phase = i / rate * 2 * Math.PI * f;
        return .001 * (.16 * Math.sin(phase) + Math.sin(harmonic * phase));
      });
      for (const [root, expected] of [[48,32], [60,-1168]]) {
        const [{cents}] = grade(take,rate,.5,root,[0]);
        assert.ok(cents !== null && Math.abs(cents - expected) < 5, `${harmonic}: ${cents} vs ${expected}`);
      }
    }
    const taps = new Float32Array(rate);
    for (const start of [.10,.60]) for (let j = 0; j < .025 * rate; j++)
      taps[Math.floor(start * rate) + j] = .25 * Math.exp(-j / (.004 * rate)) * Math.sin(j * 2.45);
    assert.ok(grade(taps,rate,.5,60,[0,0]).every(n => n.cents === null));
  }
});
test("practice log counts direction, position and bias without averaging missing notes as zero", () => {
  const { groups, totals } = summarize([{ notes: [ {offset:0,cents:35}, {offset:0,cents:-40}, {offset:2,cents:null}, {offset:0,cents:10}, {offset:0,cents:-1210}, {offset:0,cents:202} ] }]);
  assert.deepEqual(totals, { scored:5, skipped:1, different:2 });
  assert.deepEqual(groups.get("Do"), { n:3, sum:5, Sharp:1, Flat:1, "In tune":1 });
  assert.equal(groups.get("Repeated").Flat, 1);
  assert.equal(groups.get("Descending").n, 1);
  assert.equal(groups.get("First note").Sharp, 1);
  assert.equal(groups.get("Later notes").n, 2);
});
test("interval widths are relative to the starting pitch, direction-aware, and use only adjacent scored notes", () => {
  const take = (...pairs) => ({notes:pairs.map(([offset,cents]) => ({offset,cents}))});
  const {intervals} = summarize([
    take([0,75],[4,75],[7,49],[0,19]), // major third exact; minor third narrow; descending fifth wide
    take([4,0],[0,25],[7,0]),          // both at the inclusive -25 cent boundary
    take([7,-25],[4,1]),                // descending minor third, narrow
    take([0,0],[7,-1200]),              // actually moved down, not just narrow
    take([0,0],[4,null],[7,0]),         // don't bridge gaps or the takes on either side
    take([0,0],[2,0],[14,0])
  ]);
  assert.deepEqual([...intervals.keys()].sort((a,b)=>a-b),[-7,-4,-3,3,4,7]);
  assert.deepEqual(intervals.get(4),{narrow:0,inTune:1,wide:0,reversed:0,sum:0});
  assert.deepEqual(intervals.get(7),{narrow:0,inTune:1,wide:0,reversed:1,sum:-25});
  assert.equal(intervals.get(-7).wide,1);
  assert.equal(intervals.get(-7).sum,30);
  assert.equal(intervals.get(-4).inTune,1);
  for (const step of [3,-3]) assert.equal(intervals.get(step).narrow,1);
});
test("a late voiced entrance sets one grid offset; skipped beats and wrong pitches remain real", () => {
  const rate = 48000, beat = .75, delay = .49;
  const scale = [0,2,4,0];
  const waveform = sing(rate,beat,[48.75,50.75,null,48.75]);
  const delayed = new Float32Array(waveform.length + Math.round(delay * rate));
  delayed.set(waveform, Math.round(delay * rate));
  const take = gradeTake(delayed,rate,beat,48,scale);
  assert.ok(Math.abs(take.entrySeconds - delay) < .035, `Offset was ${take.entrySeconds}`);
  assert.deepEqual(take.notes.map(n => verdict(n.cents)), ["Different note","Different note","Unscored","Different note"]);
  const skipped = sing(rate,beat,[null,50,52,48]);
  const omitted = gradeTake(skipped,rate,beat,48,scale);
  assert.equal(omitted.entrySeconds,0);
  assert.deepEqual(omitted.notes.map(n => verdict(n.cents)), ["Unscored","In tune","In tune","In tune"]);
  const shortFirst = sing(rate,beat,[48,50,52,48]); shortFirst.fill(0,0,Math.round(delay * rate));
  assert.equal(gradeTake(shortFirst,rate,beat,48,scale).entrySeconds,0);
  const {timeline, notes} = gradeTake(delayed,rate,beat,48,scale,true);
  assert.deepEqual(take.notes,notes);
  assert.ok(Math.abs(timeline.windows[0].start - (take.entrySeconds + .18 * beat - .03)) < .001);
  assert.ok(Math.abs(timeline.windows[0].end - (take.entrySeconds + .82 * beat + .03)) < .001);
  assert.equal(timeline.duration,delayed.length / rate);
  assert.ok(timeline.points.filter(p => p.time < delay - .05).every(p => p.midi === null));
  assert.ok(timeline.windows[2].points.every(p => p.midi === null));
});
test("review distinguishes in-tune, slightly off and wrong-note observations", () => {
  const {timeline} = gradeTake(sing(48000,.5,[48,48.36,49]),48000,.5,48,[0,0,0],true);
  const svg = timelineMarkup(timeline);
  assert.match(svg,/circle [^>]+fill="#237248"/);
  assert.match(svg,/fill="#edb626" stroke=/);
  assert.match(svg,/stroke="#ac3934" stroke-width=/);
  assert.ok(timeline.envelope.every(n => n > 0));
});
test("a rest consumes a full beat but has no pitch target, even with sound in that beat", () => {
  const {notes, timeline} = gradeTake(sing(48000,.5,[48,60,48]),48000,.5,48,[0,null,0],true);
  assert.deepEqual(notes.map(n => n.cents),[0,null,0]);
  assert.deepEqual(timeline.windows.map(w => w.index),[0,2]);
  assert.deepEqual(timeline.rests,[{index:1,start:.5,end:1}]);
  assert.match(timelineMarkup(timeline),/2·Rest/);
});
