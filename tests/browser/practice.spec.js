import { test, expect } from "@playwright/test";

test("tab URLs survive refresh, direct links, keyboard selection and browser history", async ({page}) => {
  await page.goto("./?practice=1#ear-training");
  const selected = page.getByRole("tab",{selected:true});
  await expect(selected).toHaveAccessibleName("Ear training");
  await page.getByRole("tab",{name:"Technique"}).click();
  await expect(page).toHaveURL(/\?practice=1#technique$/);
  await page.reload();
  await expect(selected).toHaveAccessibleName("Technique");
  await selected.press("End");
  await expect(page).toHaveURL(/\?practice=1#song-work$/);
  await expect(selected).toBeFocused();
  await selected.click(); // reselecting must not add a duplicate history entry
  await page.goBack(); await expect(selected).toHaveAccessibleName("Technique");
  await page.goBack(); await expect(selected).toHaveAccessibleName("Ear training");
  await page.goForward(); await expect(selected).toHaveAccessibleName("Technique");
  await page.goto("./#unknown"); await expect(selected).toHaveAccessibleName("Warm-up");
  await expect(page).toHaveURL(/#warm-up$/);
});

// Inject a deterministic synthetic microphone, leaving the app's real Web Audio capture,
// timing, AudioWorklet, playback, analyser and persistence path intact.
async function syntheticInput(page, midi = 52, gainValue = .2) {
  await page.addInitScript(({midi, gainValue}) => {
    window.references = [];
    window.noteStarts = [];
    window.clickTimes = [];
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(context,name,options) {
        super(context,name,options);
        if (name === "take-capture") window.captureStart = options.processorOptions.startFrame / context.sampleRate;
      }
    };
    const sourceStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration <= .03) window.clickTimes.push(args[0]);
      if (args.length === 2 && Math.abs(this.buffer.duration - 18) < .01) {
        const base = 36 + 3 * args[1];
        window.references.push(440 * 2 ** ((base - 69) / 12) * this.playbackRate.value);
        window.noteStarts.push(args[0]);
      }
      return sourceStart.apply(this, args);
    };
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === "triangle") { window.references.push(this.frequency.value); window.noteStarts.push(args[0]); }
      return original.apply(this, args);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const osc = context.createOscillator(), gain = context.createGain();
      gain.gain.value = gainValue;
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      const input = context.createMediaStreamDestination();
      osc.connect(gain).connect(input); osc.start();
      window.input = input.stream;
      return input.stream;
    };
  }, {midi, gainValue});
}
async function observeAudioMode(page) {
  await page.addInitScript(() => {
    let type = "auto";
    window.modeChanges = [];
    Object.defineProperty(navigator, "audioSession", {value: {
      get type() { return type; },
      set type(next) {
        type = next;
        window.modeChanges.push([next, window.input?.getAudioTracks()[0]?.readyState ?? null]);
      }
    }});
  });
}
test("ear training only cues Do; no feedback before Done; compare and retain numeric results only", async ({page}) => {
  const errors = [], writes = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (!["GET","HEAD"].includes(r.method())) writes.push(r.url()); });
  await syntheticInput(page);
  // Simulate delayed speakers. When the click is off this clock must not hold up the sing cue.
  await page.addInitScript(() => {
    const original = AudioContext.prototype.getOutputTimestamp;
    AudioContext.prototype.getOutputTimestamp = function () {
      return window.input ? { contextTime: this.currentTime - .6, performanceTime: performance.now() } : original.call(this);
    };
  });
  await page.goto("./");
  await page.getByRole("tab",{name:"Ear training"}).click();
  await page.locator("#card").selectOption("9"); // Mi-Mi-Mi
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped", {timeout:14000});
  await expect(page.locator("#review")).toBeHidden();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([131]);
  expect(await page.evaluate(() => window.clickTimes)).toEqual([]);
  expect(await page.evaluate(() => window.captureStart - window.noteStarts[0])).toBeCloseTo(4 * .5,4);
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.locator("#review")).toContainText("3 in tune of 3 scored beats");
  await expect(page.locator(".score-window")).toHaveCount(3);
  const timing = await page.locator(".take-timeline").innerText();
  expect(Number(timing.match(/visual cue \(solid\) ≈(\d+) ms/)[1])).toBeLessThan(350);
  expect(timing).toMatch(/first detected pitch \(dotted\) ≈\d+ ms/);
  await page.getByRole("button",{name:"Play correct phrase"}).click();
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([131,165,165,165]);
  await page.getByRole("button",{name:"Play my take"}).click();
  await expect(page.locator("#listen")).toHaveText("Stop my take");
  await expect(page.locator("#take-cursor")).toHaveAttribute("visibility","visible");
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem("pitchbook.practice.v1")));
  expect(Object.keys(rows[0]).sort()).toEqual(["notes","root","section","time"]);
  const trial = page.getByText("Compare with Pitchy",{exact:true});
  await trial.click();
  const comparison = page.getByRole("table",{name:"YIN and Pitchy comparison"});
  await expect(comparison.locator("tbody tr")).toHaveCount(3);
  await expect(comparison.locator("tbody tr").first().locator("td").last()).toContainText("E3");
  await expect(comparison.locator("tbody tr").first().locator("td").last()).toContainText("In tune");
  await trial.click(); await trial.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pitchbook.practice.v1")))).toEqual(rows);
  await page.getByRole("button",{name:"Next phrase & start take"}).click();
  await expect(page.getByRole("heading",{name:"Phrase 11"})).toBeVisible();
  await expect(page.locator("#live-beat")).toContainText("Count in",{timeout:5000});
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([131,165,165,165,131]);
  await page.getByRole("button",{name:"Cancel take"}).click();
  await page.reload();
  await page.getByRole("button",{name:"Practice log"}).click();
  await expect(page.getByRole("dialog")).toContainText("1 graded take · 3 scored beats");
  expect(writes).toEqual([]); expect(errors).toEqual([]);
});
test("the last shuffled card restarts the same deck and immediately cues a new take", async ({page}) => {
  await syntheticInput(page);
  await page.goto("./"); await page.getByRole("tab",{name:"Ear training"}).click();
  await page.getByLabel("Practice order").selectOption("shuffle");
  const first = (await page.locator("#card option").first().innerText()).slice(0,2);
  await page.locator("#card").selectOption("26"); await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped",{timeout:14000});
  await page.getByRole("button",{name:"Done & review"}).click();
  await page.getByRole("button",{name:"First phrase & start take"}).click();
  await expect(page.getByRole("heading",{name:`Phrase ${first}`})).toBeVisible();
  await expect(page.locator("#live-beat")).toContainText("Count in",{timeout:5000});
  expect(await page.evaluate(()=>window.references.map(Math.round))).toEqual([131,131]);
});
test("the log derives interval widths from existing takes without rewriting history or inferring fifths", async ({page}) => {
  await page.goto("./");
  const saved = JSON.stringify([{time:1,section:"technique",root:48,notes:[
    {offset:0,cents:70},{offset:4,cents:70},{offset:7,cents:30},{offset:4,cents:0},{offset:0,cents:0}
  ]}]);
  await page.evaluate(data => localStorage.setItem("pitchbook.practice.v1",data),saved);
  await page.getByRole("button",{name:"Practice log"}).click();
  const table = page.getByRole("table",{name:"Interval width by size and direction"});
  const cells = label => table.getByRole("row",{name:new RegExp(label)}).locator("td");
  await expect(cells("Major third up")).toHaveText(["0","1","0","0","0"]);
  await expect(cells("Minor third up")).toHaveText(["1","0","0","0","-40"]);
  await expect(cells("Minor third down")).toHaveText(["0","0","1","0","+30"]);
  await expect(cells("Perfect fifth up")).toHaveText(["0","0","0","0","—"]);
  const narrow = table.getByRole("row",{name:/Minor third up/}).locator(".result-mark");
  const wide = table.getByRole("row",{name:/Minor third down/}).locator(".result-mark");
  await expect(narrow).toHaveClass(/tone-low/);
  await expect(wide).toHaveClass(/tone-high/);
  await expect(wide).not.toHaveCSS("color",await narrow.evaluate(el=>getComputedStyle(el).color));
  await expect(table.getByRole("row",{name:/Perfect fifth up/}).locator(".result-mark")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBe(saved);
});
test("the log header stays in place while trends scroll, and outside clicks dismiss the dialog", async ({page}) => {
  await page.setViewportSize({width:375,height:660});
  await page.goto("./");
  await page.evaluate(() => localStorage.setItem("pitchbook.practice.v1",JSON.stringify([
    {time:1,section:"technique",root:48,notes:[{offset:0,cents:0},{offset:4,cents:10}]}
  ])));
  const opener = page.getByRole("button",{name:"Practice log"}), dialog = page.getByRole("dialog");
  await opener.click();
  const header = dialog.locator(".log-header"), close = dialog.getByRole("button",{name:"Close",exact:true});
  const body = dialog.getByRole("region",{name:"Practice trends and recent takes"});
  const position = await header.boundingBox();
  await expect(header).toContainText("1 graded take · 2 scored beats");
  await expect(close).toBeFocused();
  await body.hover(); await page.mouse.wheel(0,900);
  await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await header.boundingBox()).toEqual(position);
  await expect(close).toBeInViewport();
  await header.click({position:{x:6,y:6}});
  await expect(dialog).toBeVisible();
  await page.mouse.click(3,3);
  await expect(dialog).not.toBeVisible();
  await expect(opener).toBeFocused();
  await opener.click();
  expect(await body.evaluate(el => el.scrollTop)).toBe(0);
  await close.click(); await expect(dialog).not.toBeVisible();
  await opener.click(); await page.keyboard.press("Escape"); await expect(dialog).not.toBeVisible();
});
test("review distinguishes a wrong note from its direction and an ungraded rest", async ({page}) => {
  await syntheticInput(page,50); // D3 against the opening C3, D3, E3
  await page.goto("./"); await page.getByRole("tab",{name:"Technique"}).click();
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByLabel("Pattern").selectOption("4");
  await page.getByLabel("Reference",{exact:true}).selectOption("root");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#live-beat")).toContainText("Beat 4 of 33",{timeout:12000});
  await page.getByRole("button",{name:"Done & review"}).click();
  const table = page.getByRole("table",{name:"Pitch feedback by beat"});
  const higher = table.getByRole("row",{name:/C3 D3 Different note 2 semitones higher/}).first();
  const lower = table.getByRole("row",{name:/E3 D3 Different note 2 semitones lower/}).first();
  await expect(higher.locator(".tone-miss")).toHaveText("Different note");
  await expect(higher.locator(".tone-high")).toHaveText("2 semitones higher");
  await expect(lower.locator(".tone-low")).toHaveText("2 semitones lower");
  await expect(table.getByText("Not graded",{exact:true}).first()).toHaveClass(/tone-neutral/);
  await expect(table.getByText("Unscored",{exact:true}).first()).toHaveClass(/tone-neutral/);
});
test("optional count-in and singing clicks, low-gain octave feedback, and opt-in WAV export", async ({page}) => {
  await syntheticInput(page,36,.001);
  await observeAudioMode(page);
  await page.goto("./"); await page.getByRole("tab",{name:"Ear training"}).click();
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByLabel("Audible metronome").check();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped", {timeout:14000});
  expect(await page.evaluate(() => window.modeChanges)).toEqual([
    ["playback",null], ["play-and-record",null], ["playback","ended"]
  ]);
  const times = await page.evaluate(() => window.clickTimes);
  expect(times).toHaveLength(4 + 3);
  expect(await page.evaluate(() => window.noteStarts)).toEqual([times[0]]);
  times.slice(1).forEach((t,i) => expect(t - times[i]).toBeCloseTo(.5,6));
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([131]);
  await expect(page.locator("#review")).toBeHidden();
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByRole("row",{name:/C3 C2 Different octave 1 octave lower/})).toHaveCount(3);
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Save WAV"}).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("pitchbook-ear-ddd-C3-120bpm.wav");
  const chunks = [];
  for await (const part of await file.createReadStream()) chunks.push(part);
  const bytes = Buffer.concat(chunks);
  expect(bytes.toString("ascii",0,4)).toBe("RIFF");
  expect(bytes.readUInt32LE(40)).toBe(bytes.length - 44);
  let peak = 0;
  for (let i = 44; i < bytes.length; i += 2) peak = Math.max(peak, Math.abs(bytes.readInt16LE(i)));
  expect(peak).toBeGreaterThan(20); expect(peak).toBeLessThan(45);
});
test("mobile navigation, presets, independent timers, and permission-denied recovery", async ({page}) => {
  await observeAudioMode(page);
  await page.setViewportSize({width:375,height:740});
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied","NotAllowedError"); }; });
  await page.goto("./");
  await page.getByRole("button",{name:"Start",exact:true}).click();
  await expect(page.getByRole("timer")).toHaveText("00:01");
  await page.getByRole("tab",{name:"Technique"}).click();
  await expect(page.getByRole("timer")).toHaveText("00:00");
  await page.getByLabel("Pattern").selectOption("4");
  await expect(page.locator("[data-slot]")).toHaveCount(33);
  await expect(page.locator(".chips .rest")).toHaveCount(3);
  await page.getByLabel("Reference",{exact:true}).selectOption("root");
  await page.getByLabel("Reference sound").selectOption("tone");
  await page.getByRole("button",{name:"Play Do"}).click();
  await expect(page.locator("#preview")).toHaveText("Stop playback");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.getByRole("status")).toContainText("Microphone access was not allowed");
  expect(await page.evaluate(() => navigator.audioSession.type)).toBe("playback");
  await expect(page.locator("#preview")).toBeEnabled();
  await page.getByRole("tab",{name:"Ear training"}).click();
  await page.getByLabel("Practice order").selectOption("shuffle");
  await page.getByLabel("Read as").selectOption("staff");
  await expect(page.getByRole("img",{name:/Treble staff/})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("tab",{name:"Warm-up"}).click();
  await expect(page.getByRole("timer")).not.toHaveText("00:00");
  await expect(page.getByRole("button",{name:"Start",exact:true})).toBeVisible();
});
test("cancelling pending mic access restores playback without stealing a later take's audio route", async ({page}) => {
  await observeAudioMode(page);
  await page.addInitScript(() => {
    window.inputs = [];
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.inputs.push(() => {
        const ctx = new AudioContext();
        const stream = ctx.createMediaStreamDestination().stream;
        resolve(stream);
        return stream;
      });
    });
  });
  await page.goto("./#ear-training");
  const start = page.getByRole("button",{name:"Start take"}), cancel = page.getByRole("button",{name:"Cancel take"});
  await start.click();
  await expect.poll(() => page.evaluate(() => window.inputs.length)).toBe(1);
  await cancel.click();
  expect(await page.evaluate(() => navigator.audioSession.type)).toBe("playback");
  await start.click();
  await expect.poll(() => page.evaluate(() => window.inputs.length)).toBe(2);
  await page.evaluate(() => { window.input = window.inputs[1](); });
  await expect(page.locator("#live-beat")).toContainText("Count in");
  await page.evaluate(() => { window.stale = window.inputs[0](); });
  await expect.poll(() => page.evaluate(() => window.stale.getTracks()[0].readyState)).toBe("ended");
  expect(await page.evaluate(() => [navigator.audioSession.type,window.input.getTracks()[0].readyState])).toEqual(["play-and-record","live"]);
  await cancel.click();
  expect(await page.evaluate(() => window.modeChanges.at(-1))).toEqual(["playback","ended"]);
});
test("Start take plays the phrase before touching the mic; cancel and slow permission cannot consume the count-in", async ({page}) => {
  await syntheticInput(page,60);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.permits = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      window.permits++;
      await new Promise(resolve => { window.allowMic = resolve; });
      return original();
    };
  });
  await page.goto("./"); await page.getByRole("tab",{name:"Technique"}).click();
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByLabel("Pattern").selectOption("1"); // short, five-note arpeggio
  await page.getByLabel("Audible metronome").check();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect.poll(() => page.evaluate(() => window.references.length)).toBe(5);
  expect(await page.evaluate(() => window.permits)).toBe(0);
  await page.getByRole("button",{name:"Cancel take"}).click();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect.poll(() => page.evaluate(() => window.permits)).toBe(1);
  await expect(page.locator("#live-beat")).toBeEmpty();
  expect(await page.evaluate(() => window.clickTimes.length)).toBe(0);
  await page.evaluate(() => {
    const beat = document.getElementById("live-beat");
    window.beatsSeen = new Set();
    new MutationObserver(() => {
      const pulse = document.querySelector(".beat-count .on")?.textContent;
      if (!document.querySelector("#beat-guide").hidden) window.beatsSeen.add(`${beat.textContent}:${pulse}`);
    }).observe(beat, { childList: true });
    window.allowMic();
  });
  await expect.poll(() => page.evaluate(() => [...window.beatsSeen]), { timeout: 10000 }).toEqual(expect.arrayContaining([
    "Count in · 1 of 4:1","Count in · 2 of 4:2","Count in · 3 of 4:3","Count in · 4 of 4:4",
    "Beat 1 of 5:1","Beat 2 of 5:2","Beat 3 of 5:3","Beat 4 of 5:4","Beat 5 of 5:1"
  ]));
  await page.getByRole("button",{name:"Cancel take"}).click();
  await expect(page.locator("#beat-guide")).toBeVisible();
  await expect(page.locator(".beat-count .on")).toHaveCount(0);
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
});
test("phrase and Do previews both swing home without a position reset", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("tab",{name:"Technique"}).click();
  const guide = page.locator("#beat-guide"), pulse = guide.locator(".on");
  await expect(guide).toBeVisible();
  const layout = () => guide.evaluate(el => [el.offsetTop, el.offsetLeft, el.offsetWidth, el.offsetHeight]);
  const box = await layout();
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Play phrase"}).click();
  await expect(pulse).toHaveText("2");
  await expect(page.locator("#beat-needle")).not.toHaveCSS("transform","matrix(1, 0, 0, 1, 0, 0)");
  await page.getByRole("button",{name:"Stop playback"}).click();
  await expect(pulse).toHaveCount(0);
  await page.getByLabel("Reference",{exact:true}).selectOption("root");
  await page.getByRole("button",{name:"Play Do"}).click();
  await expect(page.getByRole("button",{name:"Stop playback"})).toBeVisible();
  await expect(pulse).toHaveText("1");
  await expect(page.locator("#beat-caption")).toContainText("Return");
  await expect(pulse).toHaveText("2");
  await expect(page.getByRole("button",{name:"Play Do"})).toBeVisible();
  await expect(pulse).toHaveCount(0);
  expect(await layout()).toEqual(box);
});
test("Technique switches notation and stores takes for octave 1 and 5", async ({page}) => {
  await syntheticInput(page,72);
  await page.goto("./"); await page.getByRole("tab",{name:"Technique"}).click();
  await page.getByLabel("Pattern").selectOption("4");
  await page.getByLabel("Read as").selectOption("staff");
  await page.getByLabel("Octave",{exact:true}).selectOption("1");
  await expect(page.locator(".staff [data-slot]")).toHaveCount(33);
  await expect(page.locator(".staff [data-slot] title").filter({hasText:"One beat of rest"})).toHaveCount(3);
  await page.getByLabel("Read as").selectOption("solfege");
  await expect(page.locator(".chips .rest")).toHaveCount(3);
  const roots = await page.evaluate(async () => {
    const {save} = await import("./log.js");
    for (const root of [24,83,48]) save("technique",root,[{offset:0,cents:1}]);
    return JSON.parse(localStorage.getItem("pitchbook.practice.v1")).map(t=>t.root);
  });
  expect(roots).toEqual([24,83,48]);
  await page.getByLabel("Octave",{exact:true}).selectOption("5");
  await expect(page.locator("#score")).toContainText("Do = C5");
});
test("combined phrase previews leave exactly one rest beat at each repeated syllable", async ({page}) => {
  await syntheticInput(page);
  await page.goto("./"); await page.getByRole("tab",{name:"Technique"}).click();
  await page.getByLabel("Tempo").selectOption("120");
  for (const [preset, sound, gaps] of [["4","piano",[9,16,25]],["7","tone",[15]]]) {
    await page.getByLabel("Pattern").selectOption(preset);
    await page.getByLabel("Reference sound").selectOption(sound);
    await page.evaluate(() => { window.noteStarts = []; });
    await page.getByRole("button",{name:"Play phrase"}).click();
    await expect.poll(() => page.evaluate(() => window.noteStarts.length)).toBe(30);
    const times = await page.evaluate(() => window.noteStarts);
    times.slice(1).forEach((t,i) => expect(t-times[i]).toBeCloseTo(gaps.includes(i+1) ? 1 : .5,6));
  }
});
test("guided warm-up transposes during a take and independently mutes the piano on replay", async ({page}) => {
  await syntheticInput(page,48,0); // silent mic: any signal during replay must be the piano
  await page.addInitScript(() => {
    const starts = new WeakMap(), play = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
    window.pianoDurations = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (args.length === 2) starts.set(this,args[0]);
      return play.apply(this,args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (starts.has(this) && args.length === 1) window.pianoDurations.push(args[0] - starts.get(this));
      return stop.apply(this,args);
    };
  });
  await page.goto("./"); await page.getByLabel("Vocal exercise").selectOption({label:"Vee vaa vee"});
  await expect(page.getByLabel("Piano pattern")).toHaveValue("1");
  await expect(page.getByLabel("Note hold")).toHaveValue("1");
  await page.getByLabel("Note hold").selectOption("2");
  await page.getByLabel("Ending root").selectOption("49"); await page.getByLabel("Tempo").selectOption("80");
  // Compare scheduled piano attacks on the actual audio clock, not the JS call order.
  const events = () => page.evaluate(() => {
    const first = Math.min(...window.noteStarts);
    return window.references.map((f,i)=>[Math.round((window.noteStarts[i]-first)/.75*2)/2,Math.round(f)])
      .sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  });
  const expected = [[0,131],[0,165],[0,196],[2,131],[4,196],[6,131],
    [7,131],[7,165],[7,196],[8,139],[8,175],[8,208],[10,139],[12,208],[14,139]];
  await page.getByRole("button",{name:"Play warm-up"}).click();
  await expect.poll(events).toEqual(expected);
  expect(await page.evaluate(() => window.pianoDurations.filter(t => Math.abs(t-1.5) < .001))).toHaveLength(6);
  expect(await page.evaluate(() => window.input)).toBeUndefined();
  await page.getByRole("button",{name:"Stop playback"}).click();
  await page.evaluate(() => { window.references=[]; window.noteStarts=[]; });
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped",{timeout:16000});
  expect(await events()).toEqual(expected);
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByText("Check sustained notes",{exact:true}).click();
  await page.getByLabel("Recorded key").selectOption("1");
  const notes = page.getByRole("table",{name:"Sustained notes in selected key"}).locator("tbody tr");
  await expect(notes).toHaveCount(3);
  await expect(notes.first()).toContainText("Do · D♭3");
  await expect(notes.filter({hasText:"Unscored"})).toHaveCount(3);
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(...args) {
      if (this instanceof GainNode && args[0]===this.context.destination) {
        window.mix = this; window.meter = this.context.createAnalyser();
        connect.call(this,window.meter);
      }
      return connect.apply(this,args);
    };
    window.peak = () => {
      const data = new Float32Array(window.meter.fftSize);
      window.meter.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
  });
  await page.getByRole("button",{name:"Play my take"}).click();
  await expect.poll(() => page.evaluate(() => window.peak())).toBeGreaterThan(.005);
  const mix = page.getByLabel("Include piano on playback");
  await mix.uncheck();
  await expect.poll(() => page.evaluate(() => window.mix.gain.value)).toBeLessThan(.001);
  await expect.poll(() => page.evaluate(() => window.peak())).toBeLessThan(.001);
  await mix.check();
  await expect.poll(() => page.evaluate(() => window.peak())).toBeGreaterThan(.005);
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Save WAV"}).click();
  const chunks = [];
  for await (const part of await (await download).createReadStream()) chunks.push(part);
  const wav = Buffer.concat(chunks);
  expect(wav.length).toBeGreaterThan(44);
  expect(wav.subarray(44).every(v=>v===0)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBeNull();
});
test("warm-up validates crossing routes, preserves free time, and offers playback for long routes", async ({page}) => {
  await page.goto("./");
  await page.getByLabel("Root route").selectOption("past");
  await page.getByLabel("Finishing root").selectOption("49");
  await expect(page.getByRole("button",{name:"Play warm-up"})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Start take"})).toBeDisabled();
  await page.getByLabel("Finishing root").selectOption("47");
  await expect(page.getByRole("button",{name:"Start take"})).toBeEnabled();
  await page.getByLabel("Root route").selectOption("back");
  await page.getByLabel("Turning root").selectOption("83");
  await page.getByLabel("Piano pattern").selectOption("3");
  await expect(page.getByRole("button",{name:"Play warm-up"})).toBeEnabled();
  await expect(page.getByRole("button",{name:"Start take"})).toBeDisabled();
  await expect(page.locator("#take-hint")).toContainText("over 8 minutes");
  await page.getByLabel("Piano pattern").selectOption("-1");
  await expect(page.getByLabel("Note hold")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Play Do"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Start take"})).toBeEnabled();
});
test("warm-up note hold survives exercise and pattern changes and controls piano spacing", async ({page}) => {
  await syntheticInput(page);
  await page.goto("./"); await page.getByLabel("Note hold").selectOption("2");
  await page.getByLabel("Vocal exercise").selectOption({label:"Vee vaa vee"});
  await page.getByLabel("Piano pattern").selectOption("0"); // five-note major triad pattern
  await expect(page.getByLabel("Note hold")).toHaveValue("2");
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByLabel("Ending root").selectOption("49");
  await page.getByRole("button",{name:"Play warm-up"}).click();
  await expect.poll(() => page.evaluate(() => window.noteStarts.length)).toBe(19);
  const times = await page.evaluate(() => {
    const start = Math.min(...window.noteStarts);
    return window.noteStarts.map(t => Math.round((t-start)/.5*100)/100).sort((a,b)=>a-b);
  });
  expect(times).toEqual([0,0,0,2,4,6,8,10,11,11,11,12,12,12,14,16,18,20,22]);
});
test("one-beat warm-up preview puts each chord after the sung pattern and leaves a breath beat", async ({page}) => {
  await syntheticInput(page);
  await page.goto("./"); await page.getByLabel("Piano pattern").selectOption("2"); // Do-Re-Mi-Re-Do
  await page.getByLabel("Ending root").selectOption("47"); await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Play warm-up"}).click();
  await expect.poll(() => page.evaluate(() => window.noteStarts.length)).toBe(19);
  const beats = await page.evaluate(() => {
    const start = Math.min(...window.noteStarts);
    return window.noteStarts.map(t => Math.round((t-start)/.5*100)/100).sort((a,b)=>a-b);
  });
  expect(beats).toEqual([0,0,0,2,3,4,5,6,7,7,7,8,8,8,10,11,12,13,14]);
});
test("finishing a warm-up early replays only the recorded portion of its route", async ({page}) => {
  await syntheticInput(page,48);
  await page.goto("./"); await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#live-beat")).toContainText("Mi",{timeout:9000});
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByLabel("Include piano on playback")).toBeChecked();
  await page.getByText("Check sustained notes",{exact:true}).click();
  await expect(page.locator("#check-pass option")).toHaveCount(1);
  await expect(page.getByRole("table",{name:"Sustained notes in selected key"}).locator("tbody tr").first()).toContainText("In tune");
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
  await page.evaluate(() => {
    window.references=[]; window.noteStarts=[];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (args.length === 1) window.replayEnd = args[0] + this.buffer.duration;
      return original.apply(this,args);
    };
  });
  await page.getByRole("button",{name:"Play my take"}).click();
  await expect.poll(() => page.evaluate(() => Math.round(window.references[0]))).toBe(131);
  expect(await page.evaluate(() => window.noteStarts.every(t => t < window.replayEnd))).toBe(true);
});
test("song take can finish early and replay without receiving a grade or writing history", async ({page}) => {
  await syntheticInput(page,60);
  await observeAudioMode(page);
  await page.goto("./"); await page.getByRole("tab",{name:"Song work"}).click();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#live-beat")).toHaveText("00:01",{timeout:9000});
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByRole("button",{name:"Play my take"})).toBeVisible();
  await page.getByRole("button",{name:"Play my take"}).click();
  await expect(page.locator("#listen")).toHaveText("Stop my take");
  expect(await page.evaluate(() => window.modeChanges.at(-1))).toEqual(["playback","ended"]);
  await expect(page.getByRole("img",{name:/without pitch grades/})).toBeVisible();
  await expect(page.getByText("Compare with Pitchy",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBeNull();
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
  await page.getByRole("button",{name:"Use as vocal source"}).click();
  await expect(page.locator("#clip-name")).toHaveText("Recorded vocal");
  await page.getByRole("button",{name:"Review selected excerpt"}).click();
  await expect(page.getByRole("img",{name:/without pitch grades/})).toBeVisible();
});
