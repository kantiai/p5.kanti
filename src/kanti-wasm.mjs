export const SAMPLE_RATE = 24000;
export const DEFAULT_SEED = 0x5EED1234;

export class KantiError extends Error {
  constructor(message, code = "KANTI_ERROR") {
    super(message);
    this.name = "KantiError";
    this.code = code;
  }
}

export class KantiEmptyTextError extends KantiError {
  constructor(message = "Text to speak must not be empty.") {
    super(message, "KANTI_EMPTY_TEXT");
    this.name = "KantiEmptyTextError";
  }
}

export class KantiSynthesisError extends KantiError {
  constructor(message = "Kanti Tiny could not synthesize the provided text.") {
    super(message, "KANTI_SYNTHESIS_ERROR");
    this.name = "KantiSynthesisError";
  }
}

export function encodeWav(pcm, sampleRate = SAMPLE_RATE) {
  const dataBytes = pcm.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);
  const dst = new Uint8Array(buf, 44);
  if (pcm.byteOffset % 2 === 0 && isLittleEndian()) {
    dst.set(new Uint8Array(pcm.buffer, pcm.byteOffset, dataBytes));
  } else {
    for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i], true);
  }
  return new Uint8Array(buf);
}

let _le;
function isLittleEndian() {
  if (_le === undefined) {
    const b = new ArrayBuffer(2);
    new DataView(b).setUint16(0, 1, true);
    _le = new Uint8Array(b)[0] === 1;
  }
  return _le;
}

function splitUtf8Chunks(text, maxBytes) {
  const enc = new TextEncoder();
  const full = enc.encode(text);
  if (full.length <= maxBytes) return [full];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + Math.floor(maxBytes / 2));
    while (end < text.length && enc.encode(text.slice(start, end)).length < maxBytes - 4096) {
      end = Math.min(text.length, end + 1024);
    }
    if (end < text.length) {
      let cut = -1;
      for (let i = end; i > start + Math.floor((end - start) / 2); i--) {
        const ch = text[i - 1];
        if ((ch === "." || ch === "?" || ch === "!" || ch === "\n") && (i === text.length || text[i] <= " ")) {
          cut = i;
          break;
        }
      }
      if (cut < 0) {
        const sp = text.lastIndexOf(" ", end);
        if (sp > start) cut = sp + 1;
      }
      if (cut > start) end = cut;
    }
    const bytes = enc.encode(text.slice(start, end));
    if (bytes.length > 0) chunks.push(bytes);
    start = end;
  }
  return chunks;
}

export class KantiWasmEngine {
  constructor(instance) {
    this.sampleRate = SAMPLE_RATE;
    this.defaultSeed = DEFAULT_SEED;
    this._instance = instance;
    this._exports = instance.exports;
    this._memory = instance.exports.memory;
    this._textPtr = this._exports.kanti_text_buf();
    this._textCap = this._exports.kanti_text_cap();
    this._onChunk = null;
    this._queue = Promise.resolve();
    this._exports.kanti_init();
  }

  static async fromBytes(wasmBytes) {
    let engineRef = null;
    const imports = {
      env: {
        on_pcm(ptr, n) {
          if (!engineRef || !engineRef._onChunk) return 0;
          const view = new Int16Array(engineRef._memory.buffer, ptr, n);
          const copy = new Int16Array(n);
          copy.set(view);
          const keepGoing = engineRef._onChunk(copy);
          return keepGoing === false ? 1 : 0;
        },
      },
    };
    const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
    engineRef = new KantiWasmEngine(instance);
    return engineRef;
  }

  static fromBytesSync(wasmBytes) {
    let engineRef = null;
    const imports = {
      env: {
        on_pcm(ptr, n) {
          if (!engineRef || !engineRef._onChunk) return 0;
          const view = new Int16Array(engineRef._memory.buffer, ptr, n);
          const copy = new Int16Array(n);
          copy.set(view);
          const keepGoing = engineRef._onChunk(copy);
          return keepGoing === false ? 1 : 0;
        },
      },
    };
    const mod = new WebAssembly.Module(wasmBytes);
    const instance = new WebAssembly.Instance(mod, imports);
    engineRef = new KantiWasmEngine(instance);
    return engineRef;
  }

  _enqueue(fn) {
    const run = this._queue.then(fn, fn);
    this._queue = run.then(() => {}, () => {});
    return run;
  }

  _validate(text) {
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new KantiEmptyTextError();
    }
  }

  stream(text, onSamples, options = {}) {
    this._validate(text);
    if (typeof onSamples !== "function") {
      throw new KantiError("onSamples callback must be a function.", "KANTI_INVALID_CALLBACK");
    }
    const seed = (options.seed === undefined ? DEFAULT_SEED : options.seed) >>> 0;
    return this._enqueue(() => {
      const chunks = splitUtf8Chunks(text, this._textCap);
      let total = 0;
      let aborted = false;
      this._onChunk = (pcm) => {
        total += pcm.length;
        const res = onSamples(pcm);
        if (res === false) {
          aborted = true;
          return false;
        }
        return true;
      };
      try {
        for (const bytes of chunks) {
          if (aborted) break;
          if (bytes.length === 0) continue;
          const mem = new Uint8Array(this._memory.buffer, this._textPtr, bytes.length);
          mem.set(bytes);
          const rc = this._exports.kanti_say(bytes.length, seed);
          if (rc === -2) throw new KantiEmptyTextError();
          if (rc < 0) throw new KantiSynthesisError();
        }
        return total;
      } finally {
        this._onChunk = null;
      }
    });
  }

  async say(text, options = {}) {
    this._validate(text);
    const pieces = [];
    let total = 0;
    await this.stream(
      text,
      (pcm) => {
        pieces.push(pcm);
        total += pcm.length;
      },
      options
    );
    const out = new Int16Array(total);
    let offset = 0;
    for (const p of pieces) {
      out.set(p, offset);
      offset += p.length;
    }
    return out;
  }

  async sayWav(text, options = {}) {
    const pcm = await this.say(text, options);
    return encodeWav(pcm, SAMPLE_RATE);
  }
}
