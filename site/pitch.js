import { hz } from "./music.js";

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// A target-blind periodicity estimate (YIN). Never fold the answer into the target octave.
function pitch(frame, rate) {
  let energy = 0, mean = 0;
  for (const x of frame) { energy += x * x; mean += x; }
  if (energy / frame.length - (mean / frame.length) ** 2 < 0.005 ** 2) return null;
  const maxLag = Math.ceil(rate / 48), minLag = Math.floor(rate / 1450);
  const length = frame.length - maxLag;
  const norm = new Float64Array(maxLag + 1);
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let diff = 0;
    for (let i = 0; i < length; i++) diff += (frame[i] - frame[i + lag]) ** 2;
    sum += diff;
    norm[lag] = sum ? diff * lag / sum : 1;
    if (lag > minLag + 1 && norm[lag - 1] < 0.13 && norm[lag] >= norm[lag - 1]) {
      const a = norm[lag - 2], b = norm[lag - 1], c = norm[lag];
      const correction = (a - c) / (2 * (a + c - 2 * b) || 1);
      return rate / (lag - 1 + correction);
    }
  }
  return null;
}

export const tolerance = 25;
export const verdict = cents => cents == null ? "Unscored" : cents > tolerance ? "Sharp" : cents < -tolerance ? "Flat" : "In tune";

export function grade(samples, rate, beatSeconds, root, offsets) {
  const step = Math.max(1, Math.floor(rate / 12000)), reducedRate = rate / step;
  const reduced = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < reduced.length; i++) {
    let total = 0;
    for (let k = 0; k < step; k++) total += samples[i * step + k];
    reduced[i] = total / step;
  }
  const windowSize = Math.round(reducedRate * 0.06);
  return offsets.map((offset, index) => {
    const estimates = [];
    for (let j = 0; j < 9; j++) {
      const center = (index + 0.18 + j * 0.08) * beatSeconds * reducedRate;
      const start = Math.round(center - windowSize / 2);
      if (start < 0 || start + windowSize > reduced.length) continue;
      const f = pitch(reduced.subarray(start, start + windowSize), reducedRate);
      if (f !== null) estimates.push(1200 * Math.log2(f / hz(root + offset)));
    }
    if (estimates.length < 5) return { offset, cents: null, reason: "Too little clear voice" };
    const center = median(estimates);
    if (estimates.filter(c => Math.abs(c - center) <= 55).length < Math.ceil(estimates.length * 0.72)) {
      return { offset, cents: null, reason: "Pitch moved within beat" };
    }
    return { offset, cents: Math.round(center) || 0 };
  });
}
