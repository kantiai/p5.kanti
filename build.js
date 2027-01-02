// Puts the engine, the p5 part and the voice in one file: p5.kanti.js. node build.js
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const plain = (s) => s.replace(/^import [^;]+;$/gm, "").replace(/^export \{[^}]*\};$/gm, "").replace(/^export (default )?/gm, "");
const wasm = (f) => fs.readFileSync(new URL(f, import.meta.url)).toString("base64");
const out = `/* p5.kanti 1.1.0, a voice for p5.js sketches. Apache-2.0, https://github.com/kantiai/p5.kanti */
(function () {
"use strict";
${plain(read("src/kanti-wasm.mjs"))}
${plain(read("src/p5.kanti.js"))}
class Kanti {
  constructor() {
    // Two builds of the same voice. The faster one needs vector instructions, and this asks the browser for them.
    const fast = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,7,1,96,2,123,123,1,123,3,2,1,0,10,11,1,9,0,32,0,32,1,253,186,1,11]));
    const text = atob(fast ? "${wasm("src/kanti-simd.wasm")}" : "${wasm("src/kanti.wasm")}");
    this._voice = null;
    this._turn = 0;
    this.ready = P5Kanti.load(Uint8Array.from(text, (c) => c.charCodeAt(0))).then((v) => { this._voice = v; });
  }
  /** Says the text. The promise ends when the last word is heard. A new text ends the one before. */
  async speak(text) {
    const turn = ++this._turn;
    await this.ready;
    if (turn === this._turn) await this._voice.speak(String(text));
  }
  stop() { this._turn++; if (this._voice) this._voice.stop(); }
  /** How loud the voice is now, 0 to 1. */
  getLevel() { return this._voice ? this._voice.getLevel() : 0; }
  isSpeaking() { return !!(this._voice && this._voice._source); }
  /** The sound as numbers from -32768 to 32767, 24000 for each second. */
  async getSamples(text) { await this.ready; return this._voice.say(String(text)); }
}
globalThis.Kanti = Kanti;
})();
`;
fs.writeFileSync(new URL("p5.kanti.js", import.meta.url), out);
new Function(out);
console.log(`p5.kanti.js, ${(out.length / 1024).toFixed(0)} KB`);
