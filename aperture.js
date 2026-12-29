"use strict";

/**
 * Animated Tungsten Glow Aperture Mechanism & Light-Focusing System
 * - 10 overlapping curved metallic iris blades driven by real tangent geometry.
 * - Activation states: STANDBY -> ACTIVE (focusable volumetric beam) -> RESONANT.
 * - Supports aim direction, continuous focus tightness (tight laser <-> wide flood),
 *   activation shockwave rings, subtle diegetic proximity prompt, and 3 lab
 *   photocell prism nodes that charge up and tether back when lit by the beam.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function angleDistance(a, b) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  class TungstenAperture {
    constructor(config = {}) {
      this.id = config.id || "A";
      this.label = config.label || `APERTURE ${this.id}`;
      this.accent = config.accent || "amber"; // "cyan" | "amber" | "violet"
      this.pattern = config.pattern || "manual"; // "manual" | "pulse" | "sweep"
      this.patternTimer = config.phaseOffset || 0;
      this.sweepBaseAngle = config.sweepBaseAngle || 0;
      this.sweepSpan = config.sweepSpan || 1.05;
      this.cx = 0;
      this.cy = 0;
      this.outerR = 110;
      this.innerR = 78;
      this.viewW = 1280;
      this.viewH = 720;

      // Iris mechanics
      this.bladeCount = 10;
      this.openAmount = 0.44;
      this.targetOpen = 0.44;
      this.overrideOpen = null;
      this.flare = 0;
      this.ringAngle = 0;

      // Activation & light-focusing mechanics
      this.active = false;
      this.activationMix = 0; // smoothed 0..1 visual transition
      this.focus = 0.35; // 0 = tight razor beam, 1 = wide floodlight
      this.targetFocus = 0.35;
      this.beamAngle = 0;
      this.targetBeamAngle = 0;
      this.playerInRange = false;
      this.hintPulse = 0;
      this.resonant = false;
      this.resonanceMix = 0;

      // Shockwave rings fired on activation / lock / resonance
      this.shockwaves = [];

      // 3 diegetic wall photocell prism nodes to focus the beam onto
      this.nodes = [];

      // Pre-seeded heat embers rising inside the aperture core
      this.embers = Array.from({ length: 22 }, (_, i) => ({
        angle: (i / 22) * Math.PI * 2,
        dist: 0.15 + Math.random() * 0.65,
        speedY: 16 + Math.random() * 28,
        phase: Math.random() * Math.PI * 2,
        offsetY: Math.random() * 2 - 1,
        r: 0.9 + Math.random() * 1.6,
        alpha: 0.35 + Math.random() * 0.5,
      }));
    }

    resize(cx, cy, outerR, innerR, viewW, viewH) {
      this.cx = cx;
      this.cy = cy;
      this.outerR = outerR;
      this.innerR = innerR;
      this.viewW = viewW || window.innerWidth;
      this.viewH = viewH || window.innerHeight;
      this._layoutNodes();
    }

    _layoutNodes() {
      const { cx, cy, outerR, viewW, viewH } = this;
      const distX = Math.min(viewW * 0.16, outerR * 1.48);
      const upperY = Math.max(96, cy - outerR * 1.05);
      const lowerY = Math.min(viewH - 48, cy + outerR * 1.15);

      const coords = [
        { x: clamp(cx - distX, 54, viewW - 54), y: upperY, label: `${this.id}-1` },
        { x: clamp(cx + distX, 54, viewW - 54), y: upperY, label: `${this.id}-2` },
        { x: clamp(cx, 54, viewW - 54), y: lowerY, label: `${this.id}-3` },
      ];

      if (this.nodes.length !== coords.length) {
        this.nodes = coords.map((p) => ({
          x: p.x,
          y: p.y,
          label: p.label,
          charge: 0,
          locked: false,
          hit: false,
          pulse: 0,
        }));
      } else {
        for (let i = 0; i < coords.length; i++) {
          this.nodes[i].x = coords[i].x;
          this.nodes[i].y = coords[i].y;
        }
      }
    }

    isPointInsideHousing(x, y) {
      return Math.hypot(x - this.cx, y - this.cy) <= this.outerR * 1.05;
    }

    isActive() {
      return this.active;
    }

    getActivationStatus() {
      if (this.resonant) return "RESONANT";
      if (this.active) return "ACTIVE";
      if (this.playerInRange) return "READY";
      return "STANDBY";
    }

    isPlayerInRange() {
      return this.playerInRange;
    }

    getFocus() {
      return this.targetFocus;
    }

    setFocus(value) {
      this.targetFocus = clamp(value, 0.08, 0.95);
    }

    adjustFocus(delta) {
      this.setFocus(this.targetFocus + delta);
    }

    setTargetOpen(amount) {
      this.overrideOpen = amount === null ? null : clamp(amount, 0.08, 0.95);
    }

    getOpenAmount() {
      return this.openAmount;
    }

    getBeamHalfAngle() {
      // Tight focus (0.08) -> ~6°, Wide flood (0.95) -> ~31°
      return lerp(0.105, 0.54, this.focus);
    }

    getLockedCount() {
      let count = 0;
      for (const n of this.nodes) {
        if (n.locked) count += 1;
      }
      return count;
    }

    pulse(strength = 1) {
      this.flare = Math.min(1.2, this.flare + strength);
    }

    spawnShockwave(color = "amber", maxRadiusMult = 2.6) {
      this.shockwaves.push({
        radius: this.innerR * 0.45,
        maxRadius: this.outerR * maxRadiusMult,
        alpha: 0.92,
        color,
        width: 4,
      });
    }

    toggleActivation(playerPos, force) {
      // Allow toggling ON when in range (or forced by direct click/button), and OFF anytime
      const wantsActive = typeof force === "boolean" ? force : !this.active;
      if (wantsActive === this.active) return false;

      if (wantsActive && playerPos) {
        const dist = Math.hypot(playerPos.x - this.cx, playerPos.y - this.cy);
        if (dist > this.outerR * 1.65 && force !== true) {
          return false;
        }
      }

      this.active = wantsActive;
      this.pulse(wantsActive ? 1.1 : 0.45);
      this.spawnShockwave(wantsActive ? "amber" : "cyan", wantsActive ? 2.8 : 1.7);

      // Initialize aim smoothly outward toward player or right side on activation
      if (wantsActive && playerPos) {
        const dx = playerPos.x - this.cx;
        const dy = playerPos.y - this.cy;
        if (Math.hypot(dx, dy) > 20) {
          this.targetBeamAngle = Math.atan2(dy, dx);
          this.beamAngle = this.targetBeamAngle;
        }
      }
      return true;
    }

    update(dt, elapsed, playerPos, aimTarget) {
      this.hintPulse += dt;
      this.patternTimer += dt;

      // Apply autonomous activation patterns when not in manual-only mode
      if (this.pattern === "pulse") {
        // Rhythmic 4.2s duty cycle: 2.3s ON, 1.9s OFF
        const cycle = this.patternTimer % 4.2;
        const shouldBeOn = cycle < 2.3;
        if (shouldBeOn !== this.active) {
          this.active = shouldBeOn;
          this.pulse(shouldBeOn ? 0.85 : 0.3);
          this.spawnShockwave(this.accent === "cyan" ? "cyan" : "amber", 2.0);
        }
      } else if (this.pattern === "sweep") {
        if (!this.active) this.active = true;
        this.targetBeamAngle =
          this.sweepBaseAngle + Math.sin(elapsed * 0.95) * this.sweepSpan;
      }

      // Track whether player silhouette is within activation proximity
      let proximityBoost = 0;
      if (playerPos) {
        const dist = Math.hypot(playerPos.x - this.cx, playerPos.y - this.cy);
        this.playerInRange = dist <= this.outerR * 1.65;
        const senseRadius = this.outerR * 1.85;
        if (dist < senseRadius) {
          proximityBoost = Math.pow(1 - dist / senseRadius, 1.5) * 0.28;
        }
      } else {
        this.playerInRange = false;
      }

      // Smooth activation & focus interpolation
      this.activationMix = lerp(this.activationMix, this.active ? 1 : 0, Math.min(1, dt * 5.2));
      this.focus = lerp(this.focus, this.targetFocus, Math.min(1, dt * 7.5));

      // Autonomous breathing when standby; locked precisely to focus width when active
      const breath =
        0.44 +
        Math.sin(elapsed * 0.48) * 0.22 +
        Math.sin(elapsed * 0.19 + 1.1) * 0.08;

      if (this.overrideOpen !== null) {
        this.targetOpen = this.overrideOpen;
      } else if (this.active) {
        this.targetOpen = lerp(0.14, 0.86, this.focus);
      } else {
        this.targetOpen = clamp(breath + proximityBoost, 0.12, 0.85);
      }

      // Smooth mechanical actuator damping
      const smooth = Math.min(1, dt * (this.active ? 6.5 : 3.4));
      this.openAmount = lerp(this.openAmount, this.targetOpen, smooth);
      this.ringAngle = lerp(-0.22, 0.38, this.openAmount);

      // Beam aiming
      if (this.active && aimTarget) {
        const dx = aimTarget.x - this.cx;
        const dy = aimTarget.y - this.cy;
        if (Math.hypot(dx, dy) > 12) {
          this.targetBeamAngle = Math.atan2(dy, dx);
        }
      }
      this.beamAngle = lerpAngle(this.beamAngle, this.targetBeamAngle, Math.min(1, dt * 9.5));

      // Update calibration prism nodes when illuminated by focused tungsten light
      const halfAngle = this.getBeamHalfAngle();
      const intensity = lerp(1.65, 0.72, this.focus); // tighter focus charges faster!
      let allLocked = this.nodes.length > 0;

      for (const n of this.nodes) {
        n.pulse = Math.max(0, n.pulse - dt * 2.2);
        n.hit = false;

        if (this.active && this.activationMix > 0.35) {
          const toNodeAngle = Math.atan2(n.y - this.cy, n.x - this.cx);
          const diff = angleDistance(this.beamAngle, toNodeAngle);
          if (diff <= halfAngle * 0.96) {
            n.hit = true;
            if (!n.locked) {
              // Tight beam focuses energy faster onto the prism
              const edgeFactor = clamp(1 - diff / (halfAngle * 1.1), 0.35, 1);
              n.charge = clamp(n.charge + dt * 0.62 * intensity * edgeFactor, 0, 1);
              if (n.charge >= 1) {
                n.locked = true;
                n.pulse = 1;
                this.pulse(0.65);
                this.spawnShockwave("cyan", 2.1);
              }
            }
          }
        }

        if (!n.locked && !n.hit) {
          n.charge = Math.max(0, n.charge - dt * 0.14);
        }
        if (!n.locked) {
          allLocked = false;
        }
      }

      if (allLocked && !this.resonant && this.active) {
        this.resonant = true;
        this.pulse(1.2);
        this.spawnShockwave("cyan", 3.6);
        this.spawnShockwave("amber", 2.9);
      } else if (!this.active && this.resonant) {
        this.resonant = false;
        for (const n of this.nodes) {
          n.locked = false;
          n.charge = 0;
        }
      }
      this.resonanceMix = lerp(this.resonanceMix, this.resonant ? 1 : 0, Math.min(1, dt * 3));

      // Decay transient flare
      this.flare = Math.max(0, this.flare - dt * 1.8);

      // Update expanding shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const s = this.shockwaves[i];
        s.radius = lerp(s.radius, s.maxRadius, Math.min(1, dt * 5.2));
        s.alpha -= dt * 1.35;
        s.width = Math.max(1, s.width * (1 - dt * 1.4));
        if (s.alpha <= 0.01) {
          this.shockwaves.splice(i, 1);
        }
      }

      // Update drifting tungsten embers inside core
      const maxSpan = Math.max(40, this.innerR * 1.6);
      for (const e of this.embers) {
        e.offsetY -= (e.speedY / maxSpan) * dt * (this.active ? 3.2 : 2);
        if (e.offsetY < -1.05) {
          e.offsetY = 0.95;
          e.dist = Math.random() * 0.72;
          e.phase = Math.random() * Math.PI * 2;
        }
      }
    }

    /**
     * Renders the housing, incandescent tungsten core, animated iris blades,
     * prism receiver nodes, and status readout (behind the player).
     */
    renderMechanism(ctx, elapsed) {
      const { cx, cy, outerR, innerR, openAmount } = this;
      if (innerR <= 4) return;

      const flicker =
        0.92 +
        Math.sin(elapsed * 9.3) * 0.035 +
        Math.sin(elapsed * 21.7) * 0.02 +
        Math.cos(elapsed * 3.2) * 0.025;
      const baseHeat = (0.36 + openAmount * 0.64) * flicker;
      const activeBoost = this.activationMix * (0.28 + (1 - this.focus) * 0.24);
      const heat = clamp(baseHeat + activeBoost + this.flare * 0.35, 0.25, 1.45);

      ctx.save();
      ctx.translate(cx, cy);

      // 1. Warm volumetric tungsten light spill bleeding onto surrounding housing
      this._renderOuterSpill(ctx, outerR, innerR, openAmount, heat);

      // 1b. Self-contained machined titanium housing ring
      this._renderHousingBezel(ctx, outerR, innerR);

      // 2. Clipped interior assembly (tungsten furnace core + overlapping animated iris blades)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.clip();

      this._renderTungstenCore(ctx, innerR, openAmount, heat, elapsed);
      this._renderEmbers(ctx, innerR, openAmount, heat, elapsed);
      this._renderIrisBlades(ctx, innerR, openAmount, heat);

      const lipShadow = ctx.createRadialGradient(0, 0, innerR * 0.72, 0, 0, innerR);
      lipShadow.addColorStop(0, "rgba(0, 0, 0, 0)");
      lipShadow.addColorStop(0.75, "rgba(0, 0, 0, 0.28)");
      lipShadow.addColorStop(1, "rgba(0, 0, 0, 0.88)");
      ctx.fillStyle = lipShadow;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Machined actuator collar & brass pivot pins
      this._renderActuatorCollar(ctx, outerR, innerR, openAmount, heat);

      // 4. Diegetic proximity activation ring
      if (!this.active && this.playerInRange) {
        this._renderProximityPrompt(ctx, outerR, elapsed);
      }

      // 5. Shockwave rings
      this._renderShockwaves(ctx);

      // 6. Minimal technical readout tucked beneath the outer bezel
      this._renderStatusReadout(ctx, outerR, openAmount, heat);

      ctx.restore();

      // 7. Calibration prism receivers & active resonance tethers
      this._renderNodes(ctx, elapsed);
    }

    /**
     * Renders the focused volumetric tungsten light beam above the chamber
     * (call after mechanism so light illuminates the space cleanly).
     */
    renderLightBeam(ctx, elapsed, shutters) {
      if (this.activationMix <= 0.01) return;

      const { cx, cy, outerR, innerR, focus, activationMix, beamAngle } = this;
      const halfAngle = this.getBeamHalfAngle();
      const maxBeamLen = Math.hypot(this.viewW, this.viewH) * 0.92;
      const beamLen = shutters
        ? shutters.raycast(cx, cy, beamAngle, maxBeamLen)
        : maxBeamLen;
      const intensity = lerp(1.25, 0.62, focus) * activationMix;
      const startR = innerR * lerp(0.16, 0.56, focus);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(beamAngle);
      ctx.globalCompositeOperation = "lighter";

      // Wide diffused atmospheric outer scatter cone
      const outerHalf = halfAngle * 1.24;
      const scatterGrad = ctx.createRadialGradient(0, 0, startR * 0.5, 0, 0, beamLen);
      scatterGrad.addColorStop(0, `rgba(255, 196, 102, ${clamp(0.24 * intensity, 0, 0.42)})`);
      scatterGrad.addColorStop(0.28, `rgba(255, 142, 42, ${clamp(0.14 * intensity, 0, 0.25)})`);
      scatterGrad.addColorStop(0.7, `rgba(255, 100, 22, ${clamp(0.05 * intensity, 0, 0.12)})`);
      scatterGrad.addColorStop(1, "rgba(255, 90, 16, 0)");

      ctx.fillStyle = scatterGrad;
      ctx.beginPath();
      ctx.moveTo(0, -startR);
      ctx.lineTo(Math.cos(-outerHalf) * beamLen, Math.sin(-outerHalf) * beamLen);
      ctx.arc(0, 0, beamLen, -outerHalf, outerHalf);
      ctx.lineTo(0, startR);
      ctx.closePath();
      ctx.fill();

      // Focused primary tungsten beam cone
      const mainGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, beamLen * 0.88);
      if (this.resonanceMix > 0.25) {
        mainGrad.addColorStop(0, `rgba(232, 252, 255, ${clamp(0.46 * intensity, 0, 0.65)})`);
        mainGrad.addColorStop(0.22, `rgba(140, 232, 240, ${clamp(0.22 * intensity, 0, 0.35)})`);
        mainGrad.addColorStop(0.6, `rgba(255, 178, 76, ${clamp(0.12 * intensity, 0, 0.22)})`);
        mainGrad.addColorStop(1, "rgba(255, 120, 24, 0)");
      } else {
        mainGrad.addColorStop(0, `rgba(255, 248, 222, ${clamp(0.44 * intensity, 0, 0.64)})`);
        mainGrad.addColorStop(0.2, `rgba(255, 200, 96, ${clamp(0.24 * intensity, 0, 0.38)})`);
        mainGrad.addColorStop(0.55, `rgba(255, 128, 30, ${clamp(0.11 * intensity, 0, 0.2)})`);
        mainGrad.addColorStop(1, "rgba(255, 96, 18, 0)");
      }

      ctx.fillStyle = mainGrad;
      ctx.beginPath();
      ctx.moveTo(0, -startR * 0.72);
      ctx.lineTo(Math.cos(-halfAngle) * beamLen, Math.sin(-halfAngle) * beamLen);
      ctx.arc(0, 0, beamLen, -halfAngle, halfAngle);
      ctx.lineTo(0, startR * 0.72);
      ctx.closePath();
      ctx.fill();

      // Razor incandescent core shaft (especially dramatic when tightly focused)
      const coreHalf = Math.max(0.02, halfAngle * 0.28);
      const coreGrad = ctx.createLinearGradient(0, 0, beamLen * 0.72, 0);
      coreGrad.addColorStop(0, `rgba(255, 252, 236, ${clamp(0.58 * intensity, 0, 0.8)})`);
      coreGrad.addColorStop(0.45, `rgba(255, 220, 140, ${clamp(0.22 * intensity, 0, 0.38)})`);
      coreGrad.addColorStop(1, "rgba(255, 180, 72, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(0, -startR * 0.25);
      ctx.lineTo(Math.cos(-coreHalf) * beamLen * 0.8, Math.sin(-coreHalf) * beamLen * 0.8);
      ctx.lineTo(Math.cos(coreHalf) * beamLen * 0.8, Math.sin(coreHalf) * beamLen * 0.8);
      ctx.lineTo(0, startR * 0.25);
      ctx.closePath();
      ctx.fill();

      // Crisp focus edge shimmer rays
      ctx.strokeStyle = `rgba(255, 236, 182, ${clamp(0.18 * intensity, 0, 0.32)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(innerR * 0.4, -startR * 0.55);
      ctx.lineTo(Math.cos(-halfAngle) * beamLen * 0.75, Math.sin(-halfAngle) * beamLen * 0.75);
      ctx.moveTo(innerR * 0.4, startR * 0.55);
      ctx.lineTo(Math.cos(halfAngle) * beamLen * 0.75, Math.sin(halfAngle) * beamLen * 0.75);
      ctx.stroke();

      // Muzzle flare caustic ring where beam exits the aperture housing
      const flareR = outerR * (0.46 + (1 - focus) * 0.16);
      const flareGrad = ctx.createRadialGradient(innerR * 0.15, 0, 2, innerR * 0.15, 0, flareR);
      flareGrad.addColorStop(0, `rgba(255, 252, 236, ${clamp(0.55 * activationMix, 0, 0.72)})`);
      flareGrad.addColorStop(0.42, `rgba(255, 190, 88, ${clamp(0.22 * activationMix, 0, 0.35)})`);
      flareGrad.addColorStop(1, "rgba(255, 120, 24, 0)");
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(innerR * 0.15, 0, flareR, 0, Math.PI * 2);
      ctx.fill();

      // Shimmering illuminated dust specks sweeping along the active beam
      for (let i = 0; i < 10; i++) {
        const t = ((elapsed * (0.28 + (i % 3) * 0.1) + i * 0.17) % 1);
        const dist = lerp(innerR * 0.6, beamLen * 0.62, t);
        const spread = Math.sin(elapsed * 2.1 + i * 4.3) * Math.tan(halfAngle) * dist * 0.72;
        const alpha = (1 - t) * 0.48 * activationMix;
        ctx.fillStyle = `rgba(255, 240, 190, ${alpha})`;
        ctx.beginPath();
        ctx.arc(dist, spread, 1.2 + (i % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderHousingBezel(ctx, outerR, innerR) {
      const ringGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      ringGrad.addColorStop(0, "#384556");
      ringGrad.addColorStop(0.28, "#1b222c");
      ringGrad.addColorStop(0.55, "#2b3646");
      ringGrad.addColorStop(0.82, "#12171f");
      ringGrad.addColorStop(1, "#303b4a");

      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle =
        this.accent === "cyan"
          ? "rgba(99, 226, 232, 0.36)"
          : "rgba(215, 138, 56, 0.38)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    _renderOuterSpill(ctx, outerR, innerR, openAmount, heat) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const spillR = outerR * (1.28 + openAmount * 0.55 + this.activationMix * 0.28);
      const grad = ctx.createRadialGradient(0, 0, innerR * 0.15, 0, 0, spillR);
      if (this.resonanceMix > 0.2) {
        grad.addColorStop(0, `rgba(190, 248, 252, ${clamp(0.2 * heat, 0, 0.35)})`);
        grad.addColorStop(0.35, `rgba(99, 226, 232, ${clamp(0.14 * heat, 0, 0.26)})`);
        grad.addColorStop(0.68, `rgba(255, 138, 36, ${clamp(0.06 * heat, 0, 0.15)})`);
      } else {
        grad.addColorStop(0, `rgba(255, 224, 150, ${clamp(0.18 * heat * openAmount, 0, 0.36)})`);
        grad.addColorStop(0.32, `rgba(255, 148, 42, ${clamp(0.15 * heat, 0, 0.29)})`);
        grad.addColorStop(0.65, `rgba(255, 92, 16, ${clamp(0.065 * heat, 0, 0.16)})`);
      }
      grad.addColorStop(1, "rgba(255, 92, 16, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, spillR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderTungstenCore(ctx, innerR, openAmount, heat, elapsed) {
      ctx.fillStyle = "#0b0502";
      ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);

      const coreR = innerR * (0.72 + openAmount * 0.32 + this.activationMix * 0.15);
      const coreGrad = ctx.createRadialGradient(0, 0, innerR * 0.04, 0, 0, coreR);
      if (this.resonanceMix > 0.3) {
        coreGrad.addColorStop(0, "#ffffff");
        coreGrad.addColorStop(0.26, `rgba(176, 246, 252, ${clamp(0.95 * heat, 0, 1)})`);
        coreGrad.addColorStop(0.55, `rgba(255, 186, 72, ${clamp(0.86 * heat, 0, 1)})`);
        coreGrad.addColorStop(0.84, "rgba(130, 42, 8, 0.65)");
      } else {
        coreGrad.addColorStop(0, `rgba(255, 250, 228, ${clamp(0.95 * heat, 0, 1)})`);
        coreGrad.addColorStop(0.24, `rgba(255, 206, 98, ${clamp(0.92 * heat, 0, 1)})`);
        coreGrad.addColorStop(0.55, `rgba(255, 118, 22, ${clamp(0.84 * heat, 0, 1)})`);
        coreGrad.addColorStop(0.82, `rgba(130, 34, 6, ${clamp(0.62 * heat, 0, 0.8)})`);
      }
      coreGrad.addColorStop(1, "rgba(18, 6, 2, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating concentric helical tungsten filament coils inside furnace
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const spinMult = 1 + this.activationMix * 1.45;

      const drawFilamentRing = (radius, teeth, amp, rot, width, alpha) => {
        ctx.save();
        ctx.rotate(rot);
        ctx.beginPath();
        const steps = teeth * 2;
        for (let i = 0; i <= steps; i++) {
          const a = (Math.PI * 2 * i) / steps;
          const r = radius + (i % 2 === 0 ? amp : -amp);
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        ctx.strokeStyle = `rgba(255, 138, 30, ${alpha * 0.55})`;
        ctx.lineWidth = width * 2.8;
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 244, 204, ${alpha})`;
        ctx.lineWidth = width;
        ctx.stroke();
        ctx.restore();
      };

      drawFilamentRing(innerR * 0.56, 22, innerR * 0.055, elapsed * 0.16 * spinMult, 1.5, clamp(0.65 * heat, 0, 0.95));
      drawFilamentRing(innerR * 0.36, 16, innerR * 0.048, -elapsed * 0.28 * spinMult, 1.4, clamp(0.82 * heat, 0, 1));
      drawFilamentRing(innerR * 0.17, 10, innerR * 0.036, elapsed * 0.42 * spinMult, 1.25, clamp(0.92 * heat, 0, 1));

      const pinR = innerR * (0.28 + openAmount * 0.14);
      const pinGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, pinR);
      pinGrad.addColorStop(0, `rgba(255, 252, 236, ${clamp(0.88 * heat, 0, 1)})`);
      pinGrad.addColorStop(0.5, `rgba(255, 198, 92, ${clamp(0.35 * heat, 0, 0.65)})`);
      pinGrad.addColorStop(1, "rgba(255, 120, 20, 0)");
      ctx.fillStyle = pinGrad;
      ctx.beginPath();
      ctx.arc(0, 0, pinR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderEmbers(ctx, innerR, openAmount, heat, elapsed) {
      if (openAmount < 0.08) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const e of this.embers) {
        const y = e.offsetY * innerR * 0.85;
        const x =
          Math.sin(elapsed * 2.2 + e.phase) * innerR * 0.16 +
          Math.cos(e.angle) * e.dist * innerR * 0.52;
        const fade = clamp(1 - Math.abs(e.offsetY), 0, 1);
        const a = e.alpha * fade * openAmount * clamp(heat, 0.4, 1);
        if (a <= 0.02) continue;

        ctx.fillStyle = this.resonant
          ? `rgba(160, 246, 252, ${a})`
          : `rgba(255, 224, 146, ${a})`;
        ctx.beginPath();
        ctx.arc(x, y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderIrisBlades(ctx, innerR, openAmount, heat) {
      const count = this.bladeCount;
      const hpR = innerR * 0.96;
      const openFrac = lerp(0.08, 0.78, openAmount);
      const rOpen = hpR * openFrac;
      const pivotAngle = Math.asin(clamp(rOpen / hpR, 0.05, 0.95));
      const bladeLen = hpR * 1.56;

      // In Canvas 2D (+y down), rotating by +pivotAngle swings (-1, 0) clockwise (up-left),
      // leaving the central tungsten opening on the +y side and the solid metal blade on the -y side.
      const traceBladePath = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-bladeLen * 0.48, -hpR * 0.045, -bladeLen, hpR * 0.01);
        ctx.quadraticCurveTo(-bladeLen * 0.56, -hpR * 0.98, hpR * 0.36, -hpR * 0.86);
        ctx.quadraticCurveTo(hpR * 0.45, -hpR * 0.36, 0, 0);
        ctx.closePath();
      };

      for (let i = 0; i < count; i++) {
        const theta = (Math.PI * 2 * i) / count + this.ringAngle;

        ctx.save();
        ctx.rotate(theta);
        ctx.translate(hpR, 0);
        ctx.rotate(pivotAngle);

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = -2;
        ctx.shadowOffsetY = 2;

        const bladeGrad = ctx.createLinearGradient(-bladeLen * 0.9, hpR * 0.04, hpR * 0.1, -hpR * 0.72);
        bladeGrad.addColorStop(0, "#12171f");
        bladeGrad.addColorStop(0.24, "#283342");
        bladeGrad.addColorStop(0.58, "#181f29");
        bladeGrad.addColorStop(1, "#0a0d12");

        traceBladePath();
        ctx.fillStyle = bladeGrad;
        ctx.fill();
        ctx.restore();

        traceBladePath();
        ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.strokeStyle = "rgba(155, 185, 218, 0.13)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hpR * 0.12, -hpR * 0.16);
        ctx.quadraticCurveTo(-bladeLen * 0.46, -hpR * 0.24, -bladeLen * 0.78, -hpR * 0.18);
        ctx.stroke();

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.beginPath();
        ctx.moveTo(-bladeLen * 0.04, -1);
        ctx.quadraticCurveTo(-bladeLen * 0.48, -hpR * 0.05, -bladeLen * 0.95, hpR * 0.01);
        ctx.strokeStyle = this.resonant
          ? `rgba(110, 238, 245, ${clamp(0.65 * heat, 0.28, 0.95)})`
          : `rgba(255, 138, 32, ${clamp(0.58 * heat, 0.22, 0.92)})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 242, 198, ${clamp(0.84 * heat, 0.3, 1)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }
    }

    _renderActuatorCollar(ctx, outerR, innerR, openAmount, heat) {
      const collarR = innerR + (outerR - innerR) * 0.24;

      ctx.save();
      ctx.rotate(this.ringAngle);

      ctx.strokeStyle = this.active
        ? "rgba(255, 190, 92, 0.72)"
        : "rgba(195, 134, 62, 0.46)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, collarR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
      ctx.lineWidth = 3.2;
      for (let i = 0; i < this.bladeCount; i++) {
        const a = (Math.PI * 2 * i) / this.bladeCount;
        ctx.beginPath();
        ctx.arc(0, 0, collarR, a - 0.08, a + 0.08);
        ctx.stroke();
      }

      const pinR = innerR * 0.98;
      for (let i = 0; i < this.bladeCount; i++) {
        const a = (Math.PI * 2 * i) / this.bladeCount;
        const px = Math.cos(a) * pinR;
        const py = Math.sin(a) * pinR;

        ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();

        const pGrad = ctx.createRadialGradient(px - 1, py - 1, 0.4, px, py, 3.0);
        pGrad.addColorStop(0, "#f2c177");
        pGrad.addColorStop(0.65, "#9c672c");
        pGrad.addColorStop(1, "#3b240c");
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Dynamic mirrored focus/openness gauge arcs
      const gaugeR = outerR - 11;
      const arcSpan = Math.PI * 0.42;
      const fillSpan = arcSpan * openAmount;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";

      const drawGauge = (startAngle) => {
        ctx.strokeStyle = "rgba(99, 226, 232, 0.16)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, gaugeR, startAngle, startAngle + arcSpan);
        ctx.stroke();

        ctx.strokeStyle = this.active
          ? this.resonant
            ? "#80f4fa"
            : "#ffd27a"
          : `rgba(255, 186, 78, ${clamp(0.55 + heat * 0.25, 0.35, 0.92)})`;
        ctx.lineWidth = this.active ? 3.2 : 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, gaugeR, startAngle, startAngle + fillSpan);
        ctx.stroke();
      };

      drawGauge(Math.PI - arcSpan * 0.5);
      drawGauge(-arcSpan * 0.5);

      // Subtle directional aim chevron on outer collar while active
      if (this.activationMix > 0.05) {
        ctx.save();
        ctx.rotate(this.beamAngle);
        ctx.fillStyle = this.resonant
          ? `rgba(140, 244, 250, ${0.9 * this.activationMix})`
          : `rgba(255, 226, 152, ${0.92 * this.activationMix})`;
        ctx.beginPath();
        ctx.moveTo(outerR + 8, 0);
        ctx.lineTo(outerR - 1, -6);
        ctx.lineTo(outerR - 1, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Inner glowing bezel ring
      ctx.strokeStyle = this.resonant
        ? "rgba(110, 238, 246, 0.65)"
        : `rgba(255, 174, 68, ${clamp(0.35 * heat, 0.18, 0.78)})`;
      ctx.lineWidth = this.active ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, innerR + 0.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _renderProximityPrompt(ctx, outerR, elapsed) {
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 4.5);
      ctx.save();
      ctx.strokeStyle = `rgba(99, 226, 232, ${0.42 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -elapsed * 18;
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _renderShockwaves(ctx) {
      if (this.shockwaves.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const s of this.shockwaves) {
        ctx.strokeStyle =
          s.color === "cyan"
            ? `rgba(110, 236, 246, ${s.alpha})`
            : `rgba(255, 192, 88, ${s.alpha})`;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _renderNodes(ctx, elapsed) {
      const { cx, cy } = this;

      for (const n of this.nodes) {
        const r = 14;
        ctx.save();

        // Thin glowing filament tether connecting locked node back to aperture center
        if (n.locked) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = this.resonant
            ? "rgba(120, 244, 252, 0.55)"
            : "rgba(99, 226, 232, 0.32)";
          ctx.lineWidth = this.resonant ? 2 : 1.4;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -elapsed * 32;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(n.x, n.y);
          ctx.stroke();
          ctx.restore();
        }

        ctx.translate(n.x, n.y);

        // Node outer ambient glow when charging or locked
        if (n.hit || n.locked) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34 + n.pulse * 18);
          if (n.locked) {
            g.addColorStop(0, "rgba(140, 246, 252, 0.55)");
            g.addColorStop(1, "rgba(99, 226, 232, 0)");
          } else {
            g.addColorStop(0, "rgba(255, 206, 98, 0.45)");
            g.addColorStop(1, "rgba(255, 130, 28, 0)");
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 34 + n.pulse * 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Dark hexagonal photocell housing
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = "#0b0f15";
        ctx.fill();
        ctx.strokeStyle = n.locked
          ? "#72eef4"
          : n.hit
            ? "#ffca6e"
            : "rgba(140, 165, 195, 0.36)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Charge progress ring around prism
        if (n.charge > 0.01) {
          ctx.strokeStyle = n.locked ? "#8bf7fc" : "#ffb84e";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.charge);
          ctx.stroke();
        }

        // Center crystal core
        ctx.fillStyle = n.locked
          ? "#c8fbff"
          : n.hit
            ? "#ffe8b2"
            : "rgba(180, 198, 218, 0.28)";
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();

        // Subtle label
        ctx.fillStyle = n.locked
          ? "rgba(140, 244, 250, 0.85)"
          : "rgba(195, 210, 228, 0.42)";
        ctx.font = "9px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(n.label, 0, r + 8);

        ctx.restore();
      }
    }

    _renderStatusReadout(ctx, outerR, openAmount, heat) {
      const pct = Math.round(openAmount * 100);
      const locked = this.getLockedCount();
      const total = this.nodes.length;
      const statusText = this.getActivationStatus();
      const isCyan = this.accent === "cyan";

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      ctx.fillStyle = this.resonant
        ? "rgba(176, 248, 255, 0.94)"
        : isCyan
          ? "rgba(178, 242, 248, 0.86)"
          : "rgba(246, 228, 198, 0.86)";
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.fillText(this.label, 0, outerR + 10);

      ctx.fillStyle = this.resonant
        ? "rgba(110, 238, 246, 0.94)"
        : this.active
          ? isCyan
            ? `rgba(128, 244, 252, ${clamp(0.75 * heat, 0.6, 0.98)})`
            : `rgba(255, 206, 112, ${clamp(0.75 * heat, 0.6, 0.98)})`
          : this.playerInRange
            ? "rgba(140, 244, 250, 0.88)"
            : `rgba(255, 184, 88, ${clamp(0.55 * heat, 0.38, 0.78)})`;
      ctx.font = "10px ui-monospace, monospace";
      const pat = this.pattern.toUpperCase();
      ctx.fillText(`${pat} · ${statusText} · ${String(pct).padStart(2, "0")}%`, 0, outerR + 25);
      ctx.restore();
    }
  }

  /**
   * Coordinates two independent TungstenAperture units (Aperture A & Aperture B)
   * with separate activation states, focus settings, and aim angles.
   */
  class DualApertureSystem {
    constructor() {
      this.apertures = [
        new TungstenAperture({ id: "A", label: "APERTURE A // ALPHA", accent: "cyan", pattern: "manual" }),
        new TungstenAperture({ id: "B", label: "APERTURE B // BETA", accent: "amber", pattern: "pulse", phaseOffset: 0.8 }),
      ];
      this.sector3Third = new TungstenAperture({
        id: "C",
        label: "APERTURE C // GAMMA",
        accent: "amber",
        pattern: "sweep",
        sweepBaseAngle: Math.PI * 0.5,
        sweepSpan: 1.15,
      });
      this.selectedIndex = 0;
    }

    resize(layout, sector, viewW, viewH) {
      const cx = layout ? layout.cx : viewW * 0.5;
      const cy = layout ? layout.cy : viewH * 0.45;
      const ceilingY = layout ? layout.ceilingY : 76;
      const floorY = layout ? layout.floorY : viewH * 0.8;
      const chamberH = Math.max(220, floorY - ceilingY);

      if (sector === 3) {
        // Sector 03: 3 aperture mechanisms with distinct patterns (MANUAL, PULSE, SWEEP)
        const outerR = clamp(Math.min(viewW * 0.1, chamberH * 0.22), 52, 92);
        const innerR = outerR * 0.72;
        const sep = clamp(viewW * 0.24, outerR * 1.5, 290);
        this.apertures = [
          this.apertures[0],
          this.apertures[1],
          this.sector3Third,
        ];
        this.apertures[0].resize(cx - sep, cy, outerR, innerR, viewW, viewH);
        this.apertures[1].resize(cx + sep, cy, outerR, innerR, viewW, viewH);
        this.apertures[2].resize(cx, ceilingY + chamberH * 0.26, outerR * 0.92, innerR * 0.92, viewW, viewH);
        if (this.selectedIndex >= this.apertures.length) this.selectedIndex = 0;
        return;
      }

      if (this.apertures.length > 2) {
        this.apertures = [this.apertures[0], this.apertures[1]];
        if (this.selectedIndex >= 2) this.selectedIndex = 0;
      }

      let ax;
      let bx;
      let outerR;

      if (sector === 2 && layout && layout.leftPierX && layout.rightPierX) {
        ax = layout.leftPierX * 0.52;
        bx = layout.rightPierX + (viewW - layout.rightPierX) * 0.48;
        const laneHalf = Math.max(52, Math.min(ax - 18, layout.leftPierX - ax - 20));
        outerR = clamp(Math.min(laneHalf * 0.82, chamberH * 0.25), 54, 106);
      } else {
        outerR = clamp(Math.min(viewW * 0.125, chamberH * 0.28), 64, 118);
        const sep = clamp(viewW * 0.185, outerR * 1.32, 245);
        ax = cx - sep;
        bx = cx + sep;
      }

      const innerR = outerR * 0.72;
      this.apertures[0].resize(ax, cy, outerR, innerR, viewW, viewH);
      this.apertures[1].resize(bx, cy, outerR, innerR, viewW, viewH);
    }

    getSelected() {
      return this.apertures[this.selectedIndex];
    }

    selectIndex(idx) {
      if (idx >= 0 && idx < this.apertures.length) {
        this.selectedIndex = idx;
      }
    }

    cycleSelected() {
      this.selectedIndex = (this.selectedIndex + 1) % this.apertures.length;
      this.apertures[this.selectedIndex].pulse(0.35);
      return this.selectedIndex;
    }

    getNearestIndex(pos) {
      if (!pos) return this.selectedIndex;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < this.apertures.length; i++) {
        const a = this.apertures[i];
        const d = Math.hypot(pos.x - a.cx, pos.y - a.cy);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    }

    isActive() {
      return this.apertures.some((a) => a.isActive());
    }

    isPlayerInRange() {
      return this.apertures.some((a) => a.isPlayerInRange());
    }

    getFocus() {
      return this.getSelected().getFocus();
    }

    adjustFocus(delta) {
      const sel = this.getSelected();
      if (sel.isActive()) {
        sel.adjustFocus(delta);
        return;
      }
      for (const a of this.apertures) {
        if (a.isActive()) {
          a.adjustFocus(delta);
          return;
        }
      }
    }

    setFocus(value) {
      const sel = this.getSelected();
      if (sel.isActive()) {
        sel.setFocus(value);
        return;
      }
      for (const a of this.apertures) {
        if (a.isActive()) {
          a.setFocus(value);
          return;
        }
      }
    }

    pulse(strength = 1) {
      for (const a of this.apertures) {
        a.pulse(strength * 0.7);
      }
    }

    spawnShockwave(color = "amber", maxRadiusMult = 2.4) {
      for (const a of this.apertures) {
        a.spawnShockwave(color, maxRadiusMult);
      }
    }

    deactivateAll() {
      for (const a of this.apertures) {
        a.toggleActivation(null, false);
      }
    }

    toggleByIndex(idx, force) {
      const target = this.apertures[idx];
      if (!target) return false;
      this.selectedIndex = idx;
      return target.toggleActivation(null, typeof force === "boolean" ? force : !target.isActive());
    }

    toggleNearestOrSelected(playerPos, forceAllow) {
      // Prefer any aperture the player is currently standing within range of
      let targetIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < this.apertures.length; i++) {
        const a = this.apertures[i];
        if (a.isPlayerInRange()) {
          const d = playerPos ? Math.hypot(playerPos.x - a.cx, playerPos.y - a.cy) : 0;
          if (d < bestDist) {
            bestDist = d;
            targetIdx = i;
          }
        }
      }

      if (targetIdx === -1) {
        if (!forceAllow) return false;
        targetIdx = this.getNearestIndex(playerPos);
      }

      this.selectedIndex = targetIdx;
      const target = this.apertures[targetIdx];
      return target.toggleActivation(
        playerPos,
        forceAllow ? !target.isActive() : undefined
      );
    }

    handleClick(x, y) {
      for (let i = 0; i < this.apertures.length; i++) {
        if (this.apertures[i].isPointInsideHousing(x, y)) {
          this.selectedIndex = i;
          this.apertures[i].toggleActivation(null, !this.apertures[i].isActive());
          return true;
        }
      }
      return false;
    }

    update(dt, elapsed, playerPos, aimTarget) {
      // Auto-select whichever aperture the player steps right next to
      for (let i = 0; i < this.apertures.length; i++) {
        const a = this.apertures[i];
        const dist = playerPos ? Math.hypot(playerPos.x - a.cx, playerPos.y - a.cy) : Infinity;
        if (dist <= a.outerR * 1.35) {
          this.selectedIndex = i;
          break;
        }
      }

      for (let i = 0; i < this.apertures.length; i++) {
        // Only the selected active aperture follows live cursor aim; the other holds its beam angle
        const aim = i === this.selectedIndex ? aimTarget : null;
        this.apertures[i].update(dt, elapsed, playerPos, aim);
      }
    }

    renderMechanism(ctx, elapsed) {
      for (let i = 0; i < this.apertures.length; i++) {
        const a = this.apertures[i];
        a.renderMechanism(ctx, elapsed);

        // Subtle bracket arc indicating which aperture is currently selected for focus/aim
        if (i === this.selectedIndex && a.outerR > 0) {
          ctx.save();
          ctx.translate(a.cx, a.cy);
          ctx.strokeStyle =
            a.accent === "cyan"
              ? "rgba(110, 238, 246, 0.42)"
              : "rgba(255, 198, 96, 0.42)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, a.outerR + 6, -Math.PI * 0.65, -Math.PI * 0.35);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    renderLightBeam(ctx, elapsed, shutters) {
      for (const a of this.apertures) {
        a.renderLightBeam(ctx, elapsed, shutters);
      }
    }
  }

  window.TungstenAperture = TungstenAperture;
  window.DualApertureSystem = DualApertureSystem;
})();
