/**
 * p5.kanti.js - Kanti Tiny offline English text to speech add-on for p5.js.
 * Runs in WebAssembly with Web Audio playback and real-time amplitude (`getLevel()`) for reactive visuals.
 */
import { KantiWasmEngine, KantiEmptyTextError, SAMPLE_RATE, DEFAULT_SEED, encodeWav } from "./kanti-wasm.mjs";

export { SAMPLE_RATE, DEFAULT_SEED, KantiEmptyTextError, encodeWav };

export class P5Kanti {
  constructor(engine) {
    this.sampleRate = SAMPLE_RATE;
    this.defaultSeed = DEFAULT_SEED;
    this._engine = engine;
    this._audioCtx = null;
    this._analyser = null;
    this._timeData = null;
    this._source = null;
  }

  static async load(wasmSource) {
    let bytes;
    if (wasmSource instanceof Uint8Array || wasmSource instanceof ArrayBuffer) {
      bytes = wasmSource;
    } else if (typeof wasmSource === "string") {
      const resp = await fetch(wasmSource);
      if (!resp.ok) throw new Error(`Failed to fetch ${wasmSource}: ${resp.status}`);
      bytes = await resp.arrayBuffer();
    } else {
      throw new Error("Provide a URL, ArrayBuffer, or Uint8Array for kanti.wasm.");
    }
    const engine = await KantiWasmEngine.fromBytes(bytes);
    return new P5Kanti(engine);
  }

  say(text, options = {}) {
    return this._engine.say(text, options);
  }

  sayWav(text, options = {}) {
    return this._engine.sayWav(text, options);
  }

  stream(text, onSamples, options = {}) {
    return this._engine.stream(text, onSamples, options);
  }

  async speak(text, options = {}) {
    const pcm = await this.say(text, options);
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) throw new Error("Web Audio API is not available in this environment.");
    if (!this._audioCtx) {
      this._audioCtx = new AudioCtx();
      this._analyser = this._audioCtx.createAnalyser();
      this._analyser.fftSize = 512;
      this._timeData = new Float32Array(this._analyser.fftSize);
      this._analyser.connect(this._audioCtx.destination);
    }
    if (this._audioCtx.state === "suspended") {
      await this._audioCtx.resume();
    }
    this.stop();
    const buf = this._audioCtx.createBuffer(1, pcm.length, SAMPLE_RATE);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = this._audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(this._analyser);
    this._source = src;
    return new Promise((resolve) => {
      src.onended = () => {
        if (this._source === src) this._source = null;
        resolve(buf);
      };
      src.start();
    });
  }

  stop() {
    if (this._source) {
      try { this._source.stop(); } catch (_) {}
      this._source = null;
    }
  }

  /** Returns normalized RMS amplitude [0..1] during playback for p5.js draw() loops. */
  getLevel() {
    if (!this._analyser || !this._source || !this._timeData) return 0;
    this._analyser.getFloatTimeDomainData(this._timeData);
    let sum = 0;
    for (let i = 0; i < this._timeData.length; i++) sum += this._timeData[i] * this._timeData[i];
    return Math.min(1, Math.sqrt(sum / this._timeData.length) * 3.0);
  }
}

export async function loadKanti(wasmUrl = "kanti.wasm") {
  return P5Kanti.load(wasmUrl);
}
