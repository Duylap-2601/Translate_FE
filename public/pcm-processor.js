const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 2048; // ~128 ms at 16 kHz

class Pcm16Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Int16Array(CHUNK_SAMPLES);
    this._offset = 0;
    this._phase = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }

    const channelCount = input.length;
    const frameCount = input[0].length;
    if (frameCount === 0) {
      return true;
    }

    const ratio = sampleRate / TARGET_SAMPLE_RATE;

    // Resample mono-mixed input to 16 kHz Int16 PCM.
    while (this._phase < frameCount) {
      const idx = Math.floor(this._phase);
      let sample = 0;
      for (let ch = 0; ch < channelCount; ch += 1) {
        sample += input[ch][idx] || 0;
      }
      sample /= channelCount;

      const clamped = Math.max(-1, Math.min(1, sample));
      this._buffer[this._offset] =
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      this._offset += 1;

      if (this._offset >= CHUNK_SAMPLES) {
        const out = this._buffer.buffer.slice(0);
        this.port.postMessage(out, [out]);
        this._buffer = new Int16Array(CHUNK_SAMPLES);
        this._offset = 0;
      }

      this._phase += ratio;
    }

    this._phase -= frameCount;
    return true;
  }
}

registerProcessor('pcm-16k-processor', Pcm16Processor);
