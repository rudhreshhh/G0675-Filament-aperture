"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const labBackground = new window.LabBackground();
const aperture = new window.TungstenAperture();
const player = new window.Player();
const controls = new window.InputControls(canvas, () => {
  player.triggerDash();
  aperture.pulse(0.65);
});

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  lastTime: 0,
  elapsed: 0,
  initialized: false,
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

  labBackground.resize(state.width, state.height, state.dpr);
  const { cx, cy, apertureOuterR, apertureInnerR } = labBackground.layout;
  aperture.resize(cx, cy, apertureOuterR, apertureInnerR);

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

function update(dt) {
  state.elapsed += dt;

  // Sample keyboard, virtual joystick, or canvas drag steering
  controls.sample(player.x, player.y - player.bodyHeight * 0.45);

  // Update player character with smooth movement inside chamber bounds
  player.update(dt, controls, getPlayBounds());

  // Sync mobile dash button cooldown arc
  controls.updateDashCooldown(player.dashCooldownTimer, player.dashCooldown);

  // Update animated circular tungsten iris aperture (responds gently to player proximity)
  aperture.update(dt, state.elapsed, {
    x: player.x,
    y: player.y - player.bodyHeight * 0.45,
  });

  // Subtle camera parallax responding to player position
  const playerNormX = state.width > 0 ? (player.x / state.width - 0.5) * 2 : 0;
  const playerNormY = state.height > 0 ? (player.y / state.height - 0.5) * 2 : 0;
  const targetX = -playerNormX * 16;
  const targetY = -playerNormY * 8;
  const smooth = Math.min(1, dt * 4.2);

  state.parallax.x += (targetX - state.parallax.x) * smooth;
  state.parallax.y += (targetY - state.parallax.y) * smooth;

  labBackground.update(dt);
}

function renderControlHint() {
  // Keep mobile / touch screens uncluttered when on-screen controls are visible
  if (
    state.width <= 900 ||
    document.body.classList.contains("touch-active") ||
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
  ) {
    return;
  }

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
  aperture.render(ctx, elapsed);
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
  window.requestAnimationFrame(gameLoop);
}

init();
