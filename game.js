"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const backgrounds = {
  1: new window.LabBackground(),
  2: new window.SplitLaneBackground(),
  3: new window.NexusBackground(),
};

let currentSector = 1;
let activeBg = backgrounds[1];

const aperture = new window.DualApertureSystem();
const shutters = new window.ShutterBlades();
const hazards = new window.AnodeHazards();
const physics = new window.BumperPhysics();
const player = new window.Player();

const objective = new window.CaptureObjective({
  timeLimit: 32,
  onNextSector: () => switchSector(currentSector === 1 ? 2 : 3),
});

const sectorBtn1 = document.getElementById("sectorBtn1");
const sectorBtn2 = document.getElementById("sectorBtn2");
const sectorBtn3 = document.getElementById("sectorBtn3");
const aperturePillA = document.getElementById("aperturePillA");
const aperturePillB = document.getElementById("aperturePillB");
const apertureStateA = document.getElementById("apertureStateA");
const apertureStateB = document.getElementById("apertureStateB");

const controls = new window.InputControls(canvas, {
  onDash: () => {
    player.triggerDash();
    aperture.pulse(0.65);
  },
  onToggleAperture: (forceAllow) => {
    const center = { x: player.x, y: player.y - player.bodyHeight * 0.45 };
    aperture.toggleNearestOrSelected(center, forceAllow);
  },
  onCycleAperture: () => {
    aperture.cycleSelected();
  },
  onAdjustFocus: (delta) => {
    if (aperture.isActive()) {
      aperture.adjustFocus(delta);
    }
  },
  onSetFocus: (value) => {
    aperture.setFocus(value);
  },
  onSpawnOrb: () => {
    physics.spawnRandomOrb(player.x, player.y - player.bodyHeight * 0.45);
  },
  onCanvasClick: (x, y) => {
    aperture.handleClick(x, y);
  },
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

// Offscreen lighting mask used to gradually fade chamber illumination with the timer
const lightMask = document.createElement("canvas");
const lightMaskCtx = lightMask.getContext("2d");

function getPlayBounds() {
  const layout = activeBg.layout;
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

function updateSectorButtons() {
  if (sectorBtn1) sectorBtn1.classList.toggle("is-active", currentSector === 1);
  if (sectorBtn2) sectorBtn2.classList.toggle("is-active", currentSector === 2);
  if (sectorBtn3) sectorBtn3.classList.toggle("is-active", currentSector === 3);
}

function syncApertureStatusHUD() {
  const pairs = [
    { unit: aperture.apertures[0], pill: aperturePillA, stateEl: apertureStateA, idx: 0 },
    { unit: aperture.apertures[1], pill: aperturePillB, stateEl: apertureStateB, idx: 1 },
  ];
  for (const item of pairs) {
    if (!item.unit || !item.pill) continue;
    const status = item.unit.getActivationStatus();
    item.pill.classList.toggle("is-active", item.unit.isActive());
    item.pill.classList.toggle("is-ready", !item.unit.isActive() && item.unit.isPlayerInRange());
    item.pill.classList.toggle("is-selected", aperture.selectedIndex === item.idx);
    if (item.stateEl) {
      item.stateEl.textContent = status;
    }
  }
}

function switchSector(sector) {
  if (!backgrounds[sector] || sector === currentSector) return;
  if (window.LabAudio) window.LabAudio.playClick();
  currentSector = sector;
  activeBg = backgrounds[sector];
  updateSectorButtons();

  activeBg.resize(state.width, state.height, state.dpr);
  aperture.resize(activeBg.layout, currentSector, state.width, state.height);
  shutters.resize(state.width, state.height, activeBg.layout, currentSector);
  hazards.resize(state.width, state.height, activeBg.layout, currentSector);
  aperture.deactivateAll();
  aperture.spawnShockwave(sector === 2 ? "cyan" : "amber", 2.6);

  physics.orbs = [];
  physics.resize(state.width, state.height, activeBg.layout, currentSector);

  const bounds = getPlayBounds();
  const startY = Math.min(bounds.maxY - 24, activeBg.layout.floorY + 34);
  player.setPosition(state.width * 0.5, startY);

  objective.setSector(currentSector);
  objective.resize(state.width, state.height, activeBg.layout);
  objective.reset(activeBg.layout, state.width, state.height);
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

  lightMask.width = Math.max(1, state.width);
  lightMask.height = Math.max(1, state.height);

  activeBg.resize(state.width, state.height, state.dpr);
  aperture.resize(activeBg.layout, currentSector, state.width, state.height);
  shutters.resize(state.width, state.height, activeBg.layout, currentSector);
  hazards.resize(state.width, state.height, activeBg.layout, currentSector);
  physics.resize(state.width, state.height, activeBg.layout, currentSector);
  objective.resize(state.width, state.height, activeBg.layout);

  const bounds = getPlayBounds();
  if (!state.initialized) {
    const startY = Math.min(bounds.maxY - 24, activeBg.layout.floorY + 34);
    player.setPosition(state.width * 0.5, startY);
    state.initialized = true;
  } else {
    player.x = Math.min(Math.max(player.x, bounds.minX), bounds.maxX);
    player.y = Math.min(Math.max(player.y, bounds.minY), bounds.maxY);
  }
}

function update(dt) {
  state.elapsed += dt;

  const playerCenter = {
    x: player.x,
    y: player.y - player.bodyHeight * 0.45,
  };

  // Sample keyboard, virtual joystick, or canvas drag steering
  controls.sample(playerCenter.x, playerCenter.y);

  // Update player character with smooth movement inside chamber bounds
  player.update(dt, controls, getPlayBounds());

  // Resolve player collisions against angled bumper walls & split-lane divider piers
  physics.resolvePlayerCollisions(player);

  // Apply keyboard focus adjustments (Q / F or [ / ]) when selected aperture is active
  if (aperture.isActive()) {
    const focusDelta = controls.getFocusDelta(dt);
    if (focusDelta !== 0) {
      aperture.adjustFocus(focusDelta);
    }
  }

  // Update moving shutter blades (changes available light path dynamically)
  shutters.update(dt, state.elapsed);

  // Update dual independent target apertures & focused beams
  const updatedCenter = { x: player.x, y: player.y - player.bodyHeight * 0.45 };
  const aimTarget = controls.getAimTarget(updatedCenter.x, updatedCenter.y);
  aperture.update(dt, state.elapsed, updatedCenter, aimTarget);

  // Sync mobile dash cooldown ring, contextual iris button, and independent status HUD
  const selectedUnit = aperture.getSelected();
  controls.updateDashCooldown(player.dashCooldownTimer, player.dashCooldown);
  controls.updateApertureUI(
    selectedUnit.isActive(),
    selectedUnit.isPlayerInRange(),
    selectedUnit.getFocus(),
    selectedUnit.id
  );
  syncApertureStatusHUD();

  // Step overheating glass anode environmental hazards (escalates with sector & elapsed time)
  const stageProgress =
    objective.timeLimit > 0 ? 1 - objective.timeRemaining / objective.timeLimit : 0;
  hazards.update(dt, player, physics, stageProgress);

  // Step angled bumper rebound physics for orbs & sparks
  physics.update(dt, player, aperture);

  // Step dual silhouette capture objective & countdown timer
  objective.update(dt, player, aperture, physics, shutters);

  // Subtle camera parallax responding to player position
  const playerNormX = state.width > 0 ? (player.x / state.width - 0.5) * 2 : 0;
  const playerNormY = state.height > 0 ? (player.y / state.height - 0.5) * 2 : 0;
  const targetX = -playerNormX * 16;
  const targetY = -playerNormY * 8;
  const smooth = Math.min(1, dt * 4.2);

  state.parallax.x += (targetX - state.parallax.x) * smooth;
  state.parallax.y += (targetY - state.parallax.y) * smooth;

  activeBg.update(dt);
}

function renderControlHint() {
  if (
    state.width <= 900 ||
    document.body.classList.contains("touch-active") ||
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
  ) {
    return;
  }

  const { width, height } = state;
  const hint = aperture.isActive()
    ? "AIM MOUSE · Q/F FOCUS · TAB SWITCH IRIS · E / CLICK TOGGLE · R REPLAY"
    : "WASD / ARROWS · SHIFT DASH · E OR CLICK IRIS A/B · 1/2 CHAMBER";

  ctx.save();
  ctx.font = "11px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(220, 228, 238, 0.48)";
  ctx.fillText(hint, width - 18, height - 12);
  ctx.restore();
}

function renderLightFade() {
  const { width, height } = state;
  if (!objective || objective.timeLimit <= 0 || objective.status === "success") {
    return;
  }

  // Illumination ratio: 1.0 at start -> 0.0 when timer expires
  // Scales progressively darker in later sectors (01: 0.72, 02: 0.80, 03: 0.88)
  const ratio = Math.max(0, Math.min(1, objective.timeRemaining / objective.timeLimit));
  const maxDark = currentSector === 3 ? 0.88 : currentSector === 2 ? 0.8 : 0.72;
  const darkness = (1 - ratio) * maxDark;
  if (darkness <= 0.02) return;

  lightMaskCtx.save();
  lightMaskCtx.globalCompositeOperation = "source-over";
  lightMaskCtx.clearRect(0, 0, width, height);
  lightMaskCtx.fillStyle = `rgba(2, 4, 8, ${darkness.toFixed(3)})`;
  lightMaskCtx.fillRect(0, 0, width, height);

  // Punch soft visibility pools around light sources using destination-out
  lightMaskCtx.globalCompositeOperation = "destination-out";

  const punchLight = (x, y, radius, strength = 1) => {
    const g = lightMaskCtx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    g.addColorStop(0.55, `rgba(0, 0, 0, ${strength * 0.48})`);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    lightMaskCtx.fillStyle = g;
    lightMaskCtx.beginPath();
    lightMaskCtx.arc(x, y, radius, 0, Math.PI * 2);
    lightMaskCtx.fill();
  };

  // Player personal glow pool
  punchLight(player.x, player.y - player.bodyHeight * 0.45, 165 + ratio * 75, 0.95);

  // Dual aperture illumination pools (brighter & wider when active)
  for (const ap of aperture.apertures) {
    const r = ap.isActive() ? ap.outerR * 2.4 : ap.outerR * 1.45;
    punchLight(ap.cx, ap.cy, r, ap.isActive() ? 1.0 : 0.72);
  }

  // Overheating anodes glow brightly through the dark
  for (const a of hazards.anodes) {
    if (a.state === "overheat" || a.state === "warning") {
      punchLight(a.x, a.y, a.hazardRadius * 1.5, a.state === "overheat" ? 0.95 : 0.6);
    }
  }

  // Silhouette targets emit faint tracking halos in the darkness
  for (const t of objective.targets) {
    if (!t.captured) {
      punchLight(t.x, t.y, 110, 0.75);
    }
  }

  lightMaskCtx.restore();
  ctx.drawImage(lightMask, 0, 0, width, height);
}

function render() {
  const { width, height, elapsed, parallax } = state;

  ctx.fillStyle = "#04060a";
  ctx.fillRect(0, 0, width, height);

  activeBg.render(ctx, elapsed, parallax);
  aperture.renderMechanism(ctx, elapsed);
  aperture.renderLightBeam(ctx, elapsed, shutters);
  shutters.render(ctx);
  hazards.render(ctx, elapsed);
  physics.render(ctx);
  objective.render(ctx, player, aperture);
  player.render(ctx);
  renderLightFade();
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

  if (sectorBtn1) {
    sectorBtn1.addEventListener("click", (event) => {
      event.stopPropagation();
      switchSector(1);
    });
  }
  if (sectorBtn2) {
    sectorBtn2.addEventListener("click", (event) => {
      event.stopPropagation();
      switchSector(2);
    });
  }
  if (sectorBtn3) {
    sectorBtn3.addEventListener("click", (event) => {
      event.stopPropagation();
      switchSector(3);
    });
  }
  if (aperturePillA) {
    aperturePillA.addEventListener("click", (event) => {
      event.stopPropagation();
      aperture.toggleByIndex(0);
    });
  }
  if (aperturePillB) {
    aperturePillB.addEventListener("click", (event) => {
      event.stopPropagation();
      aperture.toggleByIndex(1);
    });
  }

  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyR") {
      objective.reset(activeBg.layout, state.width, state.height);
    } else if (event.code === "Digit1") {
      switchSector(1);
    } else if (event.code === "Digit2") {
      switchSector(2);
    } else if (event.code === "Digit3") {
      switchSector(3);
    }
  });

  window.requestAnimationFrame(gameLoop);
}

init();
