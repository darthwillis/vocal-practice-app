import {test, expect} from "@playwright/test";
import pkg from "@tonejs/midi";
import {wav} from "../../site/wav.js";
import {hz} from "../../site/music.js";

function reference() {
  const midi=new pkg.Midi();
  midi.header.setTempo(120);
  const piano=midi.addTrack();
  piano.name="Piano chords";
  [48,52,55].forEach(m=>piano.addNote({midi:m,time:0,duration:1}));
  const voice=midi.addTrack(); voice.channel=1; voice.name="Voice <local>";
  for (let i=0;i<8;i++) voice.addNote({midi:[60,64,62,60][i%4],time:i*.5,duration:.45});
  return {name:"synthetic.mid",mimeType:"audio/midi",buffer:Buffer.from(midi.toArray())};
}
test("choose and loop a MIDI phrase; compare an imported vocal excerpt entirely locally",async ({page})=>{
  const errors=[], writes=[], scheduled=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(r.method()!=="GET"&&r.method()!=="HEAD") writes.push(r.url());});
  await page.exposeFunction("noteScheduled",t=>scheduled.push(t));
  await page.addInitScript(()=>{
    const connect=AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect=function(destination,...args){
      if (this.buffer?.duration<=.03 && destination instanceof GainNode) window.clickOutput=destination;
      return connect.call(this,destination,...args);
    };
    const original=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if (args.length===2 && Math.abs(this.buffer.duration-18)<.01) window.noteScheduled(args[0]);
      return original.apply(this,args);
    };
  });
  await page.goto("./#song-work");
  await page.getByLabel("Import MIDI reference").setInputFiles(reference());
  await expect(page.getByRole("status")).toContainText("MIDI ready");
  await expect(page.getByLabel("Reference track")).toHaveValue("1");
  await page.getByLabel("Reference track").selectOption("0");
  await expect(page.getByRole("button",{name:"Start take"})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Play MIDI phrase"})).toBeEnabled();
  await page.getByLabel("Reference track").selectOption("1");
  await page.getByLabel("Start bar").fill("2"); await page.getByLabel("Start bar").press("Tab");
  await page.getByLabel("Transpose target").selectOption("-12");
  await page.getByLabel("Loop phrase playback").check();
  await page.getByRole("button",{name:"Play MIDI phrase"}).click();
  await expect(page.locator("#midi-position")).toContainText("Bar 2 · Beat");
  await expect(page.locator(".midi-grid")).toContainText("Bar 2");
  expect(await page.evaluate(()=>window.clickOutput.gain.value)).toBe(0);
  await page.getByLabel("Audible metronome").check();
  await expect.poll(()=>page.evaluate(()=>window.clickOutput.gain.value)).toBeGreaterThan(.99);
  await page.getByLabel("Audible metronome").uncheck();
  await expect.poll(()=>page.evaluate(()=>window.clickOutput.gain.value)).toBeLessThan(.01);
  await expect.poll(()=>scheduled.length).toBeGreaterThanOrEqual(8);
  expect(scheduled[4]-scheduled[0]).toBeCloseTo(2,3);
  await page.getByRole("button",{name:"Stop playback"}).click();
  const rate=24000;
  const x=Float32Array.from({length:3*rate},(_,i)=>{
    const t=i/rate-.5,j=Math.floor(t/.5);
    return j>=0 && j<4 && t% .5<.45 ? .2*Math.sin(2*Math.PI*hz([48,52,50,48][j])*t) : 0;
  });
  await page.getByLabel("Import vocal take").setInputFiles({name:"vocal.wav",mimeType:"audio/wav",buffer:Buffer.from(await wav(x,rate).arrayBuffer())});
  await expect(page.getByRole("status")).toContainText("Vocal ready");
  await expect(page.locator("#clip-wave")).toBeVisible();
  await page.getByLabel("Vocal end (s)").fill("2.5"); await page.getByLabel("Vocal end (s)").press("Tab");
  await page.getByLabel("Vocal start (s)").fill("0.5"); await page.getByLabel("Vocal start (s)").press("Tab");
  await page.getByRole("button",{name:"Play vocal excerpt"}).click();
  await expect(page.getByRole("button",{name:"Stop excerpt"})).toBeVisible();
  await page.getByRole("button",{name:"Stop excerpt"}).click();
  await page.getByRole("button",{name:"Review selected excerpt"}).click();
  await expect(page.locator("#review")).toContainText("4 in tune of 4 scored");
  await expect(page.locator("#review")).toContainText("MIDI bars 2–2");
  await expect(page.locator(".score-window")).toHaveCount(4);
  await page.getByRole("button",{name:"Play correct phrase"}).click();
  await expect(page.getByRole("button",{name:"Stop reference"})).toBeVisible();
  await page.getByLabel("Practice speed").selectOption("50");
  await page.getByLabel("Fit MIDI timing to excerpt length").check();
  await page.getByRole("button",{name:"Review selected excerpt"}).click();
  await expect(page.locator("#review")).toContainText("4 in tune of 4 scored notes");
  await expect(page.locator("#review")).toContainText("scaled to your selected excerpt length");
  await page.getByLabel("Import MIDI reference").setInputFiles({name:"bad.mid",mimeType:"audio/midi",buffer:Buffer.from("not MIDI")});
  await expect(page.getByRole("status")).toContainText("Could not read MIDI");
  await expect(page.getByLabel("Reference track")).toHaveValue("1");
  expect(await page.evaluate(()=>localStorage.getItem("pitchbook.practice.v1"))).toBeNull();
  expect(errors).toEqual([]);expect(writes).toEqual([]);
});
test("a MIDI phrase retry records only the mic, grades the chosen track and can be compared again",async ({page})=>{
  await page.addInitScript(()=>{
    window.clickTimes=[];
    const original=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if (this.buffer?.duration<=.03) window.clickTimes.push(args[0]);
      return original.apply(this,args);
    };
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(); await ctx.resume();
      const source=ctx.createOscillator(), gain=ctx.createGain(), dest=ctx.createMediaStreamDestination();
      source.frequency.value=261.6256; gain.gain.value=.18;
      source.connect(gain).connect(dest); source.start();
      window.input=dest.stream; return dest.stream;
    };
  });
  await page.setViewportSize({width:375,height:740});
  await page.goto("./#song-work"); await page.getByLabel("Import MIDI reference").setInputFiles(reference());
  await expect(page.getByRole("status")).toContainText("MIDI ready");
  await page.getByLabel("End bar").fill("1"); await page.getByLabel("End bar").press("Tab");
  await expect(page.getByLabel("Visual metronome")).toBeChecked();
  await expect(page.getByLabel("Audible metronome")).not.toBeChecked();
  await page.getByLabel("Visual metronome").uncheck(); await expect(page.locator("#beat-guide")).toBeHidden();
  await page.getByLabel("Visual metronome").check(); await page.getByLabel("Audible metronome").check();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#midi-position")).toContainText("Bar 1 · Beat",{timeout:8000});
  await expect(page.locator("#midi-cursor")).toHaveAttribute("visibility","visible");
  await expect(page.locator("#beat-caption")).toContainText("Sing");
  const clicks=await page.evaluate(()=>window.clickTimes);
  expect(clicks).toHaveLength(8);
  clicks.slice(1).forEach((t,i)=>expect(t-clicks[i]).toBeCloseTo(.5,5));
  await expect(page.getByRole("status")).toContainText("Recording stopped",{timeout:12000});
  expect(await page.evaluate(()=>window.input.getTracks()[0].readyState)).toBe("ended");
  await expect(page.locator("#review")).toBeHidden();
  await expect(page.locator("#midi-cursor")).toHaveAttribute("visibility","hidden");
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.locator("#review")).toContainText("2 in tune of 4 scored notes");
  const silent=new Float32Array(2*24000);
  await page.getByLabel("Import vocal take").setInputFiles({name:"silence.wav",mimeType:"audio/wav",buffer:Buffer.from(await wav(silent,24000).arrayBuffer())});
  await page.getByRole("button",{name:"Review selected excerpt"}).click();
  await expect(page.locator("#review")).toContainText("0 in tune of 0 scored notes");
  await page.getByRole("button",{name:"Review last recorded retry"}).click();
  await expect(page.locator("#review")).toContainText("2 in tune of 4 scored notes");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
