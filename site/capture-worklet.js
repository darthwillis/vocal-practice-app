// Only retain samples from the sing-in point, on the same clock as the reference tones.
class TakeCapture extends AudioWorkletProcessor {
  constructor({ processorOptions: { startFrame, maxFrames } }) {
    super();
    this.start = startFrame;
    this.buffer = new Float32Array(maxFrames);
    this.length = 0;
    this.port.onmessage = ({ data }) => { if (data === "finish") this.finish(); };
  }
  finish() {
    if (!this.buffer) return;
    const samples = this.length === this.buffer.length ? this.buffer : this.buffer.slice(0, this.length);
    this.port.postMessage(samples, [samples.buffer]);
    this.buffer = null;
  }
  process(inputs, outputs) {
    if (!this.buffer) return false;
    const channel = inputs[0]?.[0];
    const i = Math.max(0, this.start - currentFrame);
    const dest = currentFrame + i - this.start;
    const size = Math.min((channel?.length ?? outputs[0][0].length) - i, this.buffer.length - dest);
    if (size > 0) {
      if (channel) this.buffer.set(channel.subarray(i, i + size), dest);
      this.length = dest + size;
    }
    if (this.length >= this.buffer.length || dest >= this.buffer.length) { this.finish(); return false; }
    return true;
  }
}
registerProcessor("take-capture", TakeCapture);
