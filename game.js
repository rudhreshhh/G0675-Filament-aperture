"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const labBackground = new window.LabBackground();
const player = new window.Player();

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  lastTime: 0,
  elapsed: 0,
  initialized: false,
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

function getPlayBounds() {
  const layout = labBackground.layout;
  const padX = 28;
  const minY = layout ? layout.ceilingY + 76 : 96;
  const maxY = state.height - 22;
  return {
    minX: padX,
    maxX: Math.max(padX, state.width - padX),
    minY,
    maxY: Math.max(minY, maxY),
  };
}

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

  const bounds = getPlayBounds();
  if (!state.initialized) {
    const startY = Math.min(bounds.maxY - 24, labBackground.layout.floorY + 34);
    player.setPosition(state.width * 0.5, startY);
    state.initialized = true;
  } else {
    player.x = Math.min(Math.max(player.x, bounds.minX), bounds.maxX);
    player.y = Math.min(Math.max(player.y, bounds.minY), bounds.maxY);
  }
}

function setupInput() {
  const navKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);

  window.addEventListener("keydown", (event) => {
    if (navKeys.has(event.code)) {
      event.preventDefault();
    }
    const isFreshPress = !state.keys.has(event.code);
    state.keys.add(event.code);

    if (
      isFreshPress &&
      (event.code === "ShiftLeft" || event.code === "ShiftRight" || event.code === "Space")
    ) {
      player.triggerDash();
    }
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

  // Update player character with smooth movement inside chamber bounds
  player.update(dt, state, getPlayBounds());

  // Combine subtle camera parallax from player position & pointer
  const playerNormX = state.width > 0 ? (player.x / state.width - 0.5) * 2 : 0;
  const playerNormY = state.height > 0 ? (player.y / state.height - 0.5) * 2 : 0;
  const targetX = -playerNormX * 16;
  const targetY = -playerNormY * 8;
  const smooth = Math.min(1, dt * 4.2);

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

  // Subtle recessed chamber watermark behind the controllable silhouette
  ctx.strokeStyle = `rgba(255, 190, 96, ${0.26 * pulse})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, apertureInnerR * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(242, 232, 214, 0.42)";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FILAMENT APERTURE", 0, -5);

  ctx.fillStyle = `rgba(255, 178, 86, ${0.38 * pulse})`;
  ctx.font = "10px ui-monospace, monospace";
  ctx.fillText("CHAMBER 01 // ACTIVE", 0, 14);

  ctx.restore();
}

function renderControlHint() {
  const { width, height } = state;
  ctx.save();
  ctx.font = "11px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(220, 228, 238, 0.42)";
  ctx.fillText("WASD / ARROWS · SHIFT / SPACE DASH · DRAG TO MOVE", width - 18, height - 12);
  ctx.restore();
}

function render() {
  const { width, height, elapsed, parallax } = state;

  ctx.fillStyle = "#05070a";
  ctx.fillRect(0, 0, width, height);

  labBackground.render(ctx, elapsed, parallax);
  renderApertureEmblem();
  player.render(ctx);
  renderControlHint();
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
