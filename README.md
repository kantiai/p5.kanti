# p5.kanti

Give your p5.js sketch a voice, with one script tag.

[![A face in p5.js that talks when you click it](preview.png)](https://kantiai.github.io/p5.kanti/)

**[Click the face and it talks](https://kantiai.github.io/p5.kanti/)**, or [type your own sentence](https://kantiai.com/?utm_source=p5js&utm_medium=listing).

## Quick start

Add this line to `index.html`, below the line for p5.js. It works in the [p5.js web editor](https://editor.p5js.org) too.

```html
<script src="https://cdn.jsdelivr.net/gh/kantiai/p5.kanti@1.0.1/p5.kanti.js"></script>
```

Then this is a whole sketch. Click, and the circle moves with the voice.

```js
const voice = new Kanti();

function setup() {
  createCanvas(400, 400);
}

function draw() {
  background(17, 24, 39);
  fill(52, 211, 153);
  circle(200, 200, 80 + voice.getLevel() * 250);
}

function mousePressed() {
  voice.speak("Hello! I am a very small voice.");
}
```

A browser plays sound only after a click or a key, so call `speak()` from `mousePressed()` or `keyPressed()` the first time.

## What it can do

| Call | What it does |
|---|---|
| `voice.speak(text)` | Says the text. `await` it to go on after the last word. A new text ends the one before. |
| `voice.getLevel()` | How loud the voice is right now, from 0 to 1. Good for mouths, waves and lights. |
| `voice.isSpeaking()` | `true` while it speaks. |
| `voice.stop()` | Quiet at once. |
| `voice.getSamples(text)` | The sound as numbers, 24000 for each second, to draw a waveform. |

## Good to know

- One file of about 370 KB, voice included. It needs no account, no key and no server, and it works offline.
- English only.
- It is tested in p5.js 1 and 2, in Chromium and Firefox, after each change.
- `sketch.js` is the talking face. Copy it and draw your own.

Apache License 2.0. The pronunciations use the CMU Pronouncing Dictionary, see `CMUDICT-LICENSE`.
