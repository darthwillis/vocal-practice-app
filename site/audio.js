import { hz } from "./music.js";

let ctx, loaded, piano, loadingPiano, sources = new Set();
function audioMode(type) {
  const session = navigator.audioSession;
  if (!session || session.type === type) return;
  try { session.type = type; }
  catch (error) {
    // This routing hint is optional; a browser may expose it but reject the change.
    console.warn(`Audio session could not switch to ${type}; using browser routing.`, error);
  }
}
export async function prepareSound(sound) {
  if (sound !== "piano" || piano) return;
  loadingPiano ??= (async () => {
    const response = await fetch(new URL("./grand-piano.wav", import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    piano = await ctx.decodeAudioData(await response.arrayBuffer());
  })().catch(cause => {
    loadingPiano = null;
    throw new Error("The grand piano could not load. Retry or select Simple tone in Setup.", { cause });
  });
  await loadingPiano;
}
export async function audio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error("This browser does not support Web Audio. Try a current Safari, Chrome, Edge or Firefox.");
  audioMode("playback");
  ctx ??= new Audio();
  await ctx.resume();
  return ctx;
}
export async function microphone(signal) {
  if (!navigator.mediaDevices?.getUserMedia || !ctx?.audioWorklet) {
    throw new Error("Microphone practice needs a modern browser on HTTPS or localhost. Open the app directly in your browser.");
  }
  loaded ??= ctx.audioWorklet.addModule(new URL("./capture-worklet.js", import.meta.url)).catch(e => { loaded = null; throw e; });
  await loaded;
  if (signal.aborted) throw new DOMException("Take cancelled", "AbortError");
  let stream, released = false;
  function release() {
    if (released) return;
    released = true;
    signal.removeEventListener("abort", release);
    stream?.getTracks().forEach(t => t.stop());
    // Stopping the tracks alone can leave iOS playing subsequent tones through the receiver.
    audioMode("playback");
  }
  signal.addEventListener("abort", release, {once:true});
  try {
    audioMode("play-and-record");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (released) {
      // Permission may arrive after cancellation, even during a newer take.
      stream.getTracks().forEach(t => t.stop());
      throw new DOMException("Take cancelled", "AbortError");
    }
    return { stream, release };
  } catch (error) { release(); throw error; }
}
function track(source, other) {
  sources.add(source);
  source.onended = () => { source.disconnect(); other?.disconnect(); sources.delete(source); };
}
export function stopPlayback() {
  for (const source of sources) source.stop();
  sources.clear();
}
export function heardTime() {
  const stamp = ctx.getOutputTimestamp?.();
  if (stamp?.performanceTime > 0) {
    const age = (performance.now() - stamp.performanceTime) / 1000;
    if (Math.abs(age) < 1) return Math.min(ctx.currentTime, stamp.contextTime + age);
  }
  return ctx.currentTime - (ctx.outputLatency || 0);
}
export function tones(root, offsets, beat, when, sound, output = ctx.destination, until = Infinity, volume = 1, gate = .84) {
  for (let i = 0; i < offsets.length; i++) {
    const start = when + i * beat, end = start + beat * gate;
    if (start >= until) break;
    if (offsets[i] === null) continue;
    if (sound === "piano") {
      // Nine two-second strikes, C2 through C6 in six-semitone steps.
      const midi = root + offsets[i], index = Math.max(0, Math.min(8, Math.round((midi - 36) / 6)));
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = piano; source.playbackRate.value = 2 ** ((midi - (36 + 6 * index)) / 12);
      if ((Math.min(end, until) - start) * source.playbackRate.value > 2) {
        // Sustain inside this strike's decay instead of playing into the next sample.
        source.loop = true; source.loopStart = 2 * index + 1.5; source.loopEnd = 2 * index + 1.98;
      }
      gain.gain.setValueAtTime(.48 * volume, start);
      gain.gain.setValueAtTime(.48 * volume, Math.max(start,end - .05));
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain).connect(output); track(source, gain);
      source.start(start, 2 * index); source.stop(Math.min(end, until));
      continue;
    }
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = "triangle"; osc.frequency.value = hz(root + offsets[i]);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.19, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.09, end - 0.04);
    gain.gain.linearRampToValueAtTime(0, end);
    osc.connect(gain).connect(output); track(osc, gain); osc.start(start); osc.stop(Math.min(end, until));
  }
  return when + offsets.length * beat;
}
export function pianoChord(root, length, when, output, until) {
  for (const offset of [0,4,7]) tones(root, [offset], length, when, "piano", output, until, .45);
}
export function accompany(plan, start, output, until = Infinity) {
  for (const { on, root } of plan.chords) {
    const when = start + on * plan.beat;
    if (when >= until) break;
    pianoChord(root, plan.beat, when, output, until);
  }
  for (const [i,on] of plan.passStarts.entries()) {
    const when = start + on * plan.beat;
    if (when >= until) break;
    tones(plan.roots[i], plan.pattern, plan.beat * plan.beatsPerNote, when, "piano", output, until, 1, plan.beatsPerNote === 2 ? 1 : .84);
  }
  return start + plan.duration;
}
export function metronome(when, beat, beats) {
  metronomeAt(when,Array.from({length:beats},(_,i)=>i*beat));
}
export function metronomeAt(when, offsets, output = ctx.destination) {
  // A short, unpitched tap gives timing but no clue to the target note.
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .025), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let previous = 0;
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1, t = i / ctx.sampleRate;
    data[i] = .3 * (noise - previous) * Math.min(1, t / .001) * Math.exp(-t / .004);
    previous = noise;
  }
  for (const offset of offsets) {
    const tap = ctx.createBufferSource();
    tap.buffer = buffer; tap.connect(output); track(tap); tap.start(when + offset);
  }
}
export function replay(samples, rate, when = ctx.currentTime, loop = false) {
  const buffer = ctx.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer; source.loop = loop; source.connect(ctx.destination); track(source); source.start(when);
  return loop ? Infinity : when + buffer.duration;
}
export function capture({ stream, release }, start, maxSeconds, onFinish, onError) {
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "take-capture", {
    channelCount: 1, channelCountMode: "explicit", outputChannelCount: [1],
    processorOptions: { startFrame: Math.round(start * ctx.sampleRate), maxFrames: Math.ceil(maxSeconds * ctx.sampleRate) }
  });
  let cleaned = false;
  node.port.onmessage = ({ data }) => { clean(); onFinish(data); };
  node.onprocessorerror = () => { clean(); onError(new Error("Audio capture stopped unexpectedly. Please try another take.")); };
  const interrupted = () => {
    if (ctx.state !== "running" || stream.getAudioTracks().some(t => t.readyState === "ended")) {
      clean(); onError(new Error("The audio input was interrupted. Reconnect your microphone and start again."));
    }
  };
  ctx.addEventListener("statechange", interrupted);
  stream.getAudioTracks().forEach(t => t.addEventListener("ended", interrupted));
  function clean() {
    if (cleaned) return;
    cleaned = true;
    ctx.removeEventListener("statechange", interrupted);
    stream.getAudioTracks().forEach(t => t.removeEventListener("ended", interrupted));
    node.port.onmessage = null; node.onprocessorerror = null; node.port.close();
    source.disconnect(); node.disconnect();
    release();
  }
  // The worklet leaves its output silent: never monitor the microphone through speakers.
  try { source.connect(node).connect(ctx.destination); }
  catch (error) { clean(); throw error; }
  return { finish: () => node.port.postMessage("finish"), cancel: clean };
}
