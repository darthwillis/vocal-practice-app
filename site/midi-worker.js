import { readMidi } from "./song.js";
self.onmessage = async ({data}) => {
  try { self.postMessage({song:await readMidi(new Uint8Array(data))}); }
  catch (e) { self.postMessage({error:`Could not read MIDI: ${e.message || String(e)}`}); }
};
