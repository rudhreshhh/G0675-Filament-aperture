"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const labBackground = new window.LabBackground();

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  lastTime: 0,
  elapsed: 0,
  keys: new Set(),
  pointer: {
    x: 0,
    y: 0,
    down: false,
  },
  parallax: {
    x: 0,
    y: 0,
  },
};

function resizeCanvas() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;

  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;

  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

  if (!state.pointer.x && !state.pointer.y) {
    state.pointer.x = state.width * 0.5;
    state.pointer.y = state.height * 0.5;
  }

  labBackground.resize(state.width, state.height, state.dpr);
}

function setupInput() {
  window.addEventListener("keydown", (event) => {
    state.keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    state.keys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    state.keys.clear();
    state.pointer.down = false;
  });

  canvas.addEventListener("pointermove", (event) => {
    state.pointer.x = event.clientX;
    state.pointer.y = event.clientY;
  });

  canvas.addEventListener("pointerdown", (event) => {
    state.pointer.x = event.clientX;
    state.pointer.y = event.clientY;
    state.pointer.down = true;
  });

  window.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });
}

function update(dt) {
  state.elapsed += dt;

  // Smoothly damp subtle camera parallax based on pointer position
  const normX = state.width > 0 ? (state.pointer.x / state.width - 0.5) * 2 : 0;
  const normY = state.height > 0 ? (state.pointer.y / state.height - 0.5) * 2 : 0;
  const targetX = -normX * 14;
  const targetY = -normY * 9;
  const smooth = Math.min(1, dt * 4.5);

  state.parallax.x += (targetX - state.parallax.x) * smooth;
  state.parallax.y += (targetY - state.parallax.y) * smooth;

  labBackground.update(dt);
}

function renderApertureEmblem() {
  const { elapsed } = state;
  const { cx, cy, apertureInnerR } = labBackground.layout;
  const pulse = 0.85 + Math.sin(elapsed * 1.8) * 0.15;

  ctx.save();
  ctx.translate(cx, cy);

  // Delicate tungsten filament hairline ring inside the recessed aperture chamber
  ctx.strokeStyle = `rgba(255, 190, 96, ${0.42 * pulse})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, apertureInnerR * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Clean futuristic wordmark seated calmly in the chamber center
  ctx.fillStyle = "rgba(242, 232, 214, 0.9)";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FILAMENT APERTURE", 0, -6);

  ctx.fillStyle = `rgba(255, 178, 86, ${0.65 * pulse})`;
  ctx.font = "11px ui-monospace, monospace";
  ctx.fillText("CHAMBER 01 // READY", 0, 16);

  ctx.restore();
}

function render() {
  const { width, height, elapsed, parallax } = state;

  ctx.fillStyle = "#05070a";
  ctx.fillRect(0, 0, width, height);

  labBackground.render(ctx, elapsed, parallax);
  renderApertureEmblem();
}

function gameLoop(timestamp) {
  if (!state.lastTime) {
    state.lastTime = timestamp;
  }

  // Clamp delta time (max 50ms) to avoid large jumps after tab switches
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  update(dt);
  render();

  window.requestAnimationFrame(gameLoop);
}

function init() {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  setupInput();
  window.requestAnimationFrame(gameLoop);
}

init();
