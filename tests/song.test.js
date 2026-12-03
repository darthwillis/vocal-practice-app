import test from "node:test";
import assert from "node:assert/strict";
import pkg from "@tonejs/midi";
import {readMidi, chooseTrack, initialTrack, songPhrase, songBeatAt} from "../site/song.js";
import {gradeTake} from "../site/pitch.js";
import {hz} from "../site/music.js";

test("meter and tempo changes, rests, track isolation and phrase-edge clipping survive MIDI import", async () => {
  const m=new pkg.Midi(), q=m.header.ppq;
  m.header.tempos=[{ticks:4*q,bpm:60}]; // implicit 120 BPM before bar 2
  m.header.timeSignatures=[{ticks:0,timeSignature:[4,4]},{ticks:4*q,timeSignature:[3,4]}];
  m.header.update();
  const harmony=m.addTrack(), voice=m.addTrack();
  harmony.name="Accompaniment"; voice.name="<Lead>"; voice.channel=1;
  for (const midi of [48,52,55]) harmony.addNote({midi,ticks:0,durationTicks:2*q});
  voice.addNote({midi:60,ticks:3*q,durationTicks:2*q});
  voice.addNote({midi:64,ticks:6*q,durationTicks:2*q});
  const song=await readMidi(m.toArray()), sel={...initialTrack(song),speed:50,transpose:-12};
  assert.equal(song.tracks[sel.track].label,"2. <Lead> · Ch 2");
  assert.deepEqual(song.bars.map(b=>b.start),[0,2,5]);
  const phrase=songPhrase(song,{...sel,from:2,to:2});
  assert.deepEqual(phrase.notes,[{midi:48,bar:2,start:0,duration:2},{midi:52,bar:2,start:4,duration:2}]);
  assert.equal(phrase.duration,6);
  assert.equal(phrase.beat,2);
  assert.equal(phrase.ungradable,"");
  assert.match(songPhrase(song,{...sel,...chooseTrack(song,0)}).ungradable,/Overlapping/);
  assert.match(songPhrase(song,{...sel,from:2,to:1}).error,/start and end/);
  await assert.rejects(readMidi(new Uint8Array(8)),/Standard MIDI/);
});
test("MIDI scoring uses variable note lengths, ignores rests and preserves real detuning", () => {
  const spans=[{start:.2,duration:.3},{start:.67,duration:.56},{start:1.28,duration:.16}];
  const offsets=[0,5,2], r=24000;
  const samples=Float32Array.from({length:Math.round(1.5*r)},(_,i)=>{
    const t=i/r, j=spans.findIndex(n=>t>=n.start && t<n.start+n.duration);
    return j<0 || j===1 ? 0 : .2*Math.sin(2*Math.PI*hz(60+offsets[j]+(j===2?.37:0))*t);
  });
  const a=gradeTake(samples,r,.5,60,offsets,true,{spans});
  assert.ok(Math.abs(a.notes[0].cents)<4);
  assert.equal(a.notes[1].cents,null);
  assert.ok(Math.abs(a.notes[2].cents-37)<4);
  assert.ok(a.timeline.windows[2].start>=1.28 && a.timeline.windows[2].end<=1.44);
});
test("the song beat grid follows within-bar tempo changes, meter, speed and silent beats",async()=>{
  const m=new pkg.Midi(), q=m.header.ppq;
  m.header.tempos=[{ticks:0,bpm:120},{ticks:q,bpm:60}];
  m.header.timeSignatures=[{ticks:0,timeSignature:[3,4]},{ticks:3*q,timeSignature:[6,8]}];
  m.header.update();
  const track=m.addTrack(); track.addNote({midi:60,ticks:q,durationTicks:q});
  track.addNote({midi:62,ticks:5*q,durationTicks:q});
  const song=await readMidi(m.toArray()), phrase=songPhrase(song,{track:0,from:1,to:2,transpose:0,speed:50});
  assert.deepEqual(phrase.pulses.map(p=>p.time),[0,1,3,5,6,7,8,9,10]);
  assert.deepEqual(songBeatAt(phrase,5.5),{pulse:{time:5,bar:2,number:1,count:6},phase:3.5});
  assert.equal(songBeatAt(phrase,0).pulse.number,1);
  assert.equal(songBeatAt(phrase,phrase.duration),null);
  const second=songPhrase(song,{track:0,from:2,to:2,transpose:-12,speed:100});
  assert.deepEqual(second.pulses.map(p=>p.time),[0,.5,1,1.5,2,2.5]);
  assert.equal(second.beat,.5);
});
