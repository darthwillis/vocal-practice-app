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
  const maxLag = Math.ceil(rate / 48), minLag = Math.floor(rate / 1450);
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

export function grade(samples, rate, beatSeconds, root, offsets) {
  const step = Math.max(1, Math.floor(rate / 12000)), reducedRate = rate / step;
  const reduced = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < reduced.length; i++) {
    let total = 0;
    for (let k = 0; k < step; k++) total += samples[i * step + k];
    reduced[i] = total / step;
  }
  const windowSize = Math.round(reducedRate * 0.06);
  // Use typical short-window level rather than the peak (a click or consonant).
  const levels = [];
  for (let i = 0; i + windowSize <= reduced.length; i += windowSize)
    levels.push(rms(reduced.subarray(i, i + windowSize)));
  levels.sort((a, b) => a - b);
  const typical = levels[Math.floor(levels.length * .8)] ?? 0;
  const gate = Math.max(.00008, Math.min(.005, typical * .03));
  return offsets.map((offset, index) => {
    const estimates = [];
    let available = 0, audible = 0;
    for (let j = 0; j < 9; j++) {
      const center = (index + 0.18 + j * 0.08) * beatSeconds * reducedRate;
      const start = Math.round(center - windowSize / 2);
      if (start < 0 || start + windowSize > reduced.length) continue;
      available++;
      const frame = reduced.subarray(start, start + windowSize);
      if (rms(frame) < gate) continue;
      audible++;
      const f = pitch(frame, reducedRate);
      if (f !== null) estimates.push(1200 * Math.log2(f / hz(root + offset)));
    }
    if (estimates.length < 5) return { offset, cents: null, reason: available < 5 ? "Beat not fully recorded" : audible < 5 ? "Very little sound on this beat" : "Sound present, no clear pitch" };
    const center = median(estimates);
    if (estimates.filter(c => Math.abs(c - center) <= 55).length < Math.max(5, Math.ceil(estimates.length * 0.72))) {
      return { offset, cents: null, reason: "Pitch moved within beat" };
    }
    return { offset, cents: Math.round(center) || 0 };
  });
}
