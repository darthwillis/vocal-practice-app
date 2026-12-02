import { test, expect } from "@playwright/test";

// Inject a deterministic synthetic microphone, leaving the app's real Web Audio capture,
// timing, AudioWorklet, playback, analyser and persistence path intact.
async function syntheticInput(page, midi = 64) {
  await page.addInitScript(midi => {
    window.references = [];
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === "triangle") window.references.push(this.frequency.value);
      return original.apply(this, args);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const osc = context.createOscillator(), gain = context.createGain();
      gain.gain.value = .2;
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      const input = context.createMediaStreamDestination();
      osc.connect(gain).connect(input); osc.start();
      window.input = input.stream;
      return input.stream;
    };
  }, midi);
}
test("ear training only cues Do; no feedback before Done; compare and retain numeric results only", async ({page}) => {
  const errors = [], writes = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (!["GET","HEAD"].includes(r.method())) writes.push(r.url()); });
  await syntheticInput(page);
  await page.goto("./");
  await page.getByRole("tab",{name:"Ear training"}).click();
  await page.locator("#card").selectOption("9"); // Mi-Mi-Mi
  await page.getByLabel("Tempo").selectOption("120");
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#stage-status")).toContainText("Recording stopped", {timeout:14000});
  await expect(page.locator("#review")).toBeHidden();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([262]);
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.locator("#review")).toContainText("3 in tune of 3 scored beats");
  await page.getByRole("button",{name:"Play correct phrase"}).click();
  expect(await page.evaluate(() => window.references.map(Math.round))).toEqual([262,330,330,330]);
  await page.getByRole("button",{name:"Play my take"}).click();
  await expect(page.locator("#listen")).toHaveText("Stop my take");
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem("pitchbook.practice.v1")));
  expect(Object.keys(rows[0]).sort()).toEqual(["notes","root","section","time"]);
  await page.reload();
  await page.getByRole("button",{name:"Practice log"}).click();
  await expect(page.getByRole("dialog")).toContainText("1 graded take · 3 scored beats");
  expect(writes).toEqual([]); expect(errors).toEqual([]);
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
  await expect(page.locator("[data-slot]")).toHaveCount(30);
  await page.getByLabel("Reference",{exact:true}).selectOption("root");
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
test("song take can finish early and replay without receiving a grade or writing history", async ({page}) => {
  await syntheticInput(page,60);
  await page.goto("./"); await page.getByRole("tab",{name:"Song work"}).click();
  await page.getByRole("button",{name:"Start take"}).click();
  await expect(page.locator("#live-beat")).toHaveText("00:01",{timeout:9000});
  await page.getByRole("button",{name:"Done & review"}).click();
  await expect(page.getByRole("button",{name:"Play my take"})).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("pitchbook.practice.v1"))).toBeNull();
  expect(await page.evaluate(() => window.input.getTracks()[0].readyState)).toBe("ended");
});
