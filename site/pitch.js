import { hz } from "./music.js";

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

function rms(frame) {
  let energy = 0, mean = 0;
  for (const x of frame) { energy += x * x; mean += x; }
  return Math.sqrt(Math.max(0, energy / frame.length - (mean / frame.length) ** 2));
}

// A target-blind periodicity estimate (YIN). Never fold the answer into the target octave.
function pitch(frame, rate) {
  const maxLag = Math.min(Math.ceil(rate / 24), Math.floor(frame.length * .38)), minLag = Math.floor(rate / 2600);
  const length = frame.length - maxLag;
  const norm = new Float64Array(maxLag + 1);
  let sum = 0, first = null, best = null;
  for (let lag = 1; lag <= maxLag; lag++) {
    if (first && lag > first.period * 3.08 + 2) break;
    let diff = 0;
    for (let i = 0; i < length; i++) diff += (frame[i] - frame[i + lag]) ** 2;
    sum += diff;
    norm[lag] = sum ? diff * lag / sum : 1;
    if (lag > minLag + 1 && norm[lag - 1] < 0.13 &&
        norm[lag - 2] > norm[lag - 1] && norm[lag] >= norm[lag - 1]) {
      const a = norm[lag - 2], b = norm[lag - 1], c = norm[lag];
      const correction = (a - c) / (2 * (a + c - 2 * b) || 1);
      const period = lag - 1 + correction;
      const error = Math.max(0, b - (a - c) * correction / 4);
      if (!first) {
        first = best = { period, error };
        if (error < .01) break;
      } else {
        // A loud second/third harmonic can make the first valley look convincing.
        // Prefer a longer period only when it explains substantially more of the waveform.
        const ratio = period / first.period, harmonic = Math.round(ratio);
        if ((harmonic === 2 || harmonic === 3) && Math.abs(ratio - harmonic) < .06 &&
            error < best.error * .45 && best.error - error > .009) best = { period, error };
      }
    }
  }
  return best ? rate / best.period : null;
}

export const tolerance = 25;
export const semitonesAway = cents => Math.sign(cents) * Math.round(Math.abs(cents) / 100);
export function verdict(cents) {
  if (cents == null) return "Unscored";
  const steps = semitonesAway(cents);
  if (steps) return steps % 12 === 0 ? "Different octave" : "Different note";
  return cents > tolerance ? "Sharp" : cents < -tolerance ? "Flat" : "In tune";
}

// Find a sustained rise within beat one without using the target pitches. Don't
// relabel beat two as beat one, or shift a continuous voice because it got louder.
function entryDelay(reduced, rate, beat, typical, gate, win) {
  const hop = Math.round(.02 * rate);
  const last = Math.min(reduced.length - 2 * win, Math.floor(Math.min(.64, beat * .8, beat - .12) * rate));
  if (last < 4 * hop) return null;
  const level = start => rms(reduced.subarray(start, start + hop));
  const opening = median([level(0), level(hop), level(2 * hop), level(3 * hop)]);
  const threshold = Math.max(2 * gate, typical * .1);
  if (opening >= threshold) return null;
  const rise = Math.max(threshold, 4 * opening);
  for (let t = 4 * hop; t <= last; t += hop) {
    if (level(t) < rise || level(t + hop) < rise || level(t + 2 * hop) < rise) continue;
    const f = pitch(reduced.subarray(t, t + win), rate);
    const g = pitch(reduced.subarray(t + win, t + 2 * win), rate);
    if (f && g && Math.abs(1200 * Math.log2(f / g)) < 100) return { seconds: t / rate, hz: Math.sqrt(f * g) };
  }
  return null;
}

export function gradeTake(samples, rate, beatSeconds, root, offsets, includeTimeline = false, { detect = pitch, fixedEntry, spans } = {}) {
  const step = Math.max(1, Math.floor(rate / (root >= 72 ? 24000 : 12000))), reducedRate = rate / step;
  const reduced = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < reduced.length; i++) {
    let total = 0;
    for (let k = 0; k < step; k++) total += samples[i * step + k];
    reduced[i] = total / step;
  }
  const windowSize = Math.round(reducedRate * (root < 36 ? .12 : .06));
  // Use typical short-window level rather than the peak (a click or consonant).
  const levels = [];
  for (let i = 0; i + windowSize <= reduced.length; i += windowSize)
    levels.push(rms(reduced.subarray(i, i + windowSize)));
  levels.sort((a, b) => a - b);
  const typical = levels[Math.floor(levels.length * .8)] ?? 0;
  const gate = Math.max(.00008, Math.min(.005, typical * .03));
  function readBeat(offset, index, shift, windows) {
    if (offset === null) return { offset, cents: null };
    const estimates = [];
    const points = [];
    const on=(spans?.[index].start ?? index*beatSeconds)+shift, length=spans?.[index].duration ?? beatSeconds;
    let available = 0, audible = 0;
    for (let j = 0; j < 9; j++) {
      const center = (on + (0.18 + j * 0.08) * length) * reducedRate;
      const start = Math.round(center - windowSize / 2);
      if (start < 0 || start + windowSize > reduced.length) continue;
      if (spans && (start < on*reducedRate-1 || start+windowSize > (on+length)*reducedRate+1)) continue;
      available++;
      const frame = reduced.subarray(start, start + windowSize);
      const loud = rms(frame) >= gate;
      if (loud) audible++;
      const f = loud ? detect(frame, reducedRate) : null;
      if (f !== null) estimates.push(1200 * Math.log2(f / hz(root + offset)));
      if (windows) points.push({ time: (start + windowSize / 2) / reducedRate, midi: f === null ? null : 69 + 12 * Math.log2(f / 440) });
    }
    if (windows && points.length) windows.push({
      index, target: root + offset, start: points[0].time - windowSize / (2 * reducedRate),
      end: points.at(-1).time + windowSize / (2 * reducedRate), points
    });
    if (estimates.length < 5) return { offset, cents: null, reason: available < 5 ? "Beat not fully recorded" : audible < 5 ? "Very little sound on this beat" : "Sound present, no clear pitch" };
    const center = median(estimates);
    if (estimates.filter(c => Math.abs(c - center) <= 55).length < Math.max(5, Math.ceil(estimates.length * 0.72))) {
      return { offset, cents: null, reason: "Pitch moved within beat" };
    }
    return { offset, cents: Math.round(center) || 0 };
  }
  let windows = includeTimeline ? [] : null;
  let entrySeconds = fixedEntry ?? 0;
  let notes = offsets.map((o, i) => readBeat(o, i, entrySeconds, windows));
  if (fixedEntry === undefined && notes.length && notes[0].cents === null) {
    const entry = entryDelay(spans ? reduced.subarray(Math.round(spans[0].start*reducedRate)) : reduced, reducedRate, spans?.[0].duration ?? beatSeconds, typical, gate, windowSize);
    if (entry) {
      const shiftedWindows = includeTimeline ? [] : null;
      const aligned = offsets.map((o, i) => readBeat(o, i, entry.seconds, shiftedWindows));
      const onsetCents = 1200 * Math.log2(entry.hz / hz(root + offsets[0]));
      // The shifted first slot must contain the entry we heard, not its neighbor.
      if (aligned[0].cents !== null && Math.abs(aligned[0].cents - onsetCents) <= 75 &&
          aligned.filter(n => n.cents !== null).length >= notes.filter(n => n.cents !== null).length) {
        notes = aligned; entrySeconds = entry.seconds; windows = shiftedWindows;
      }
    }
  }
  if (!includeTimeline) return { notes, entrySeconds };
  const duration = samples.length / rate;
  const bins = Math.min(samples.length, 700);
  const envelope = Array.from({ length: bins }, (_, i) => {
    const a = Math.floor(i * samples.length / bins), b = Math.floor((i + 1) * samples.length / bins);
    return rms(samples.subarray(a, b));
  });
  const points = windows.flatMap(w => w.points.map(p => ({ ...p, cents: p.midi === null || notes[w.index].cents === null ? null : Math.round(100 * (p.midi - w.target)) })));
  // Outside the scorer's windows, sample for context only. Bound the work on a two-minute song.
  const hop = Math.max(windowSize, Math.ceil(reduced.length / 500));
  for (let a = 0; a + windowSize <= reduced.length; a += hop) {
    const time = (a + windowSize / 2) / reducedRate;
    if (windows.some(w => time >= w.start && time <= w.end)) continue;
    const frame = reduced.subarray(a, a + windowSize);
    const f = rms(frame) >= gate ? detect(frame, reducedRate) : null;
    points.push({ time, midi: f === null ? null : 69 + 12 * Math.log2(f / 440), cents: null });
  }
  const rests = offsets.flatMap((o, i) => {
    const start = entrySeconds + i * beatSeconds;
    return o === null && start < duration ? [{index: i, start, end: Math.min(duration, start + beatSeconds)}] : [];
  });
  return { notes, entrySeconds, timeline: { duration, envelope, windows, rests, points: points.sort((a,b) => a.time - b.time), graded: offsets.length > 0 } };
}
export const grade = (...args) => gradeTake(...args).notes;
