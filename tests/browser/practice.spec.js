import { test, expect } from "@playwright/test";

// Inject a deterministic synthetic microphone, leaving the app's real Web Audio capture,
// timing, AudioWorklet, playback, analyser and persistence path intact.
async function syntheticInput(page, midi = 52, gainValue = .2) {
  await page.addInitScript(({midi, gainValue}) => {
    window.references = [];
    window.noteStarts = [];
    window.clickTimes = [];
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
  await page.reload();
  await page.getByRole("button",{name:"Practice log"}).click();
  await expect(page.getByRole("dialog")).toContainText("1 graded take · 3 scored beats");
  expect(writes).toEqual([]); expect(errors).toEqual([]);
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
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBe(saved);
});
test("optional count-in and singing clicks, low-gain octave feedback, and opt-in WAV export", async ({page}) => {
  await syntheticInput(page,36,.001);
  await page.goto("./"); await page.getByRole("tab",{name:"Ear training"}).click();
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByLabel("Audible metronome").check();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped", {timeout:14000});
  const times = await page.evaluate(() => window.clickTimes);
  expect(times).toHaveLength(4 + 3);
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
test("song take can finish early and replay without receiving a grade or writing history", async ({page}) => {
  await syntheticInput(page,60);
  await page.goto("./"); await page.getByRole("tab",{name:"Song work"}).click();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#live-beat")).toHaveText("00:01",{timeout:9000});
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByRole("button",{name:"Play my take"})).toBeVisible();
  await expect(page.getByRole("img",{name:/without pitch grades/})).toBeVisible();
  await expect(page.getByText("Compare with Pitchy",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBeNull();
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
});
