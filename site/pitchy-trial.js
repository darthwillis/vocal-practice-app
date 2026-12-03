import { PitchDetector } from "./vendor/pitchy.js";
import { gradeTake } from "./pitch.js";

export function comparePitchy(samples, rate, beat, root, offsets, entrySeconds) {
  let detector;
  function detect(frame, sampleRate) {
    detector ??= PitchDetector.forFloat32Array(frame.length);
    const [frequency, clarity] = detector.findPitch(frame, sampleRate);
    // Reject low-clarity estimates and accidental end-of-frame noise correlations.
    return clarity >= .9 && frequency >= Math.max(24, 2.5 * sampleRate / frame.length) && frequency <= 2600
      ? frequency : null;
  }
  return gradeTake(samples, rate, beat, root, offsets, false, { detect, fixedEntry: entrySeconds }).notes;
}
