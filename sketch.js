const voice = new Kanti();
const lines = [
  "Hello! I am a very small voice.",
  "Click me again. I have more to say.",
  "My mouth follows the sound.",
  "Now change this sketch, and make me yours.",
];
let next = 0, line = "Click to make me talk", mouth = 0;

function setup() {
  createCanvas(windowWidth, windowHeight);
}

function draw() {
  const u = min(width, height) / 10;
  mouth = lerp(mouth, voice.getLevel(), 0.35);
  background(17, 24, 39);
  noStroke();
  fill(52, 211, 153);
  circle(width / 2, height * 0.42, u * 6);
  fill(17, 24, 39);
  const blink = frameCount % 200 < 7 ? 0.08 : 1;
  ellipse(width / 2 - u * 1.1, height * 0.42 - u * 0.8, u * 0.6, u * 0.8 * blink);
  ellipse(width / 2 + u * 1.1, height * 0.42 - u * 0.8, u * 0.6, u * 0.8 * blink);
  ellipse(width / 2, height * 0.42 + u * 1.1, u * (1.9 - mouth * 1.2), u * (0.18 + mouth * 5));
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(min(u * 0.75, width / 20));
  text(line, width / 2, height * 0.86);
}

function mousePressed() {
  line = lines[next++ % lines.length];
  voice.speak(line);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
