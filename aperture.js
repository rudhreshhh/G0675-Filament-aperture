"use strict";

/**
 * Animated Tungsten Glow Aperture Mechanism
 * - Deep incandescent tungsten filament furnace core glowing behind the blades.
 * - 10 overlapping curved metallic iris blades pivoting on real tangent geometry
 *   so the central circular opening smoothly expands and contracts.
 * - Mechanically linked actuator collar, hinge pins, hot leading-edge reflections,
 *   rising heat embers, and subtle proximity response to the player silhouette.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  class TungstenAperture {
    constructor() {
      this.cx = 0;
      this.cy = 0;
      this.outerR = 160;
      this.innerR = 115;

      // Iris mechanics
      this.bladeCount = 10;
      this.openAmount = 0.48; // 0 = nearly shut, 1 = wide open
      this.targetOpen = 0.48;
      this.overrideOpen = null; // optional gameplay override
      this.flare = 0; // transient energy burst [0..1]
      this.ringAngle = 0;

      // Pre-seeded heat embers rising inside the aperture core
      this.embers = Array.from({ length: 18 }, (_, i) => ({
        angle: (i / 18) * Math.PI * 2,
        dist: 0.15 + Math.random() * 0.65,
        speedY: 16 + Math.random() * 26,
        phase: Math.random() * Math.PI * 2,
        offsetY: Math.random() * 2 - 1,
        r: 0.9 + Math.random() * 1.6,
        alpha: 0.35 + Math.random() * 0.5,
      }));
    }

    resize(cx, cy, outerR, innerR) {
      this.cx = cx;
      this.cy = cy;
      this.outerR = outerR;
      this.innerR = innerR;
    }

    setTargetOpen(amount) {
      this.overrideOpen = amount === null ? null : clamp(amount, 0.08, 0.95);
    }

    getOpenAmount() {
      return this.openAmount;
    }

    pulse(strength = 1) {
      this.flare = Math.min(1, this.flare + strength);
    }

    update(dt, elapsed, playerPos) {
      // Autonomous slow mechanical breathing cycle (closed-ish → wide open → closed-ish)
      const breath =
        0.44 +
        Math.sin(elapsed * 0.48) * 0.24 +
        Math.sin(elapsed * 0.19 + 1.1) * 0.1;

      // Subtle proximity response when the glowing silhouette approaches the chamber
      let proximityBoost = 0;
      if (playerPos) {
        const dist = Math.hypot(playerPos.x - this.cx, playerPos.y - this.cy);
        const senseRadius = this.outerR * 1.85;
        if (dist < senseRadius) {
          proximityBoost = Math.pow(1 - dist / senseRadius, 1.5) * 0.34;
        }
      }

      this.targetOpen =
        this.overrideOpen !== null
          ? this.overrideOpen
          : clamp(breath + proximityBoost, 0.12, 0.88);

      // Smooth mechanical actuator damping
      const smooth = Math.min(1, dt * 3.4);
      this.openAmount = lerp(this.openAmount, this.targetOpen, smooth);

      // Actuator ring rotation is mechanically linked to blade openness
      this.ringAngle = lerp(-0.22, 0.38, this.openAmount);

      // Decay transient pulse flare
      this.flare = Math.max(0, this.flare - dt * 1.8);

      // Update drifting tungsten embers inside core
      const maxSpan = Math.max(40, this.innerR * 1.6);
      for (const e of this.embers) {
        e.offsetY -= (e.speedY / maxSpan) * dt * 2;
        if (e.offsetY < -1.05) {
          e.offsetY = 0.95;
          e.dist = Math.random() * 0.72;
          e.phase = Math.random() * Math.PI * 2;
        }
      }
    }

    render(ctx, elapsed) {
      const { cx, cy, outerR, innerR, openAmount } = this;
      if (innerR <= 4) return;

      const flicker =
        0.92 +
        Math.sin(elapsed * 9.3) * 0.035 +
        Math.sin(elapsed * 21.7) * 0.02 +
        Math.cos(elapsed * 3.2) * 0.025;
      const heat = clamp((0.36 + openAmount * 0.64) * flicker + this.flare * 0.35, 0.25, 1.35);

      ctx.save();
      ctx.translate(cx, cy);

      // 1. Warm volumetric tungsten light spill bleeding onto surrounding housing
      this._renderOuterSpill(ctx, outerR, innerR, openAmount, heat);

      // 2. Clipped interior assembly (tungsten furnace core + overlapping animated iris blades)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.clip();

      this._renderTungstenCore(ctx, innerR, openAmount, heat, elapsed);
      this._renderEmbers(ctx, innerR, openAmount, heat, elapsed);
      this._renderIrisBlades(ctx, innerR, openAmount, heat);

      // Subtle inner recessed vignette lip so blades feel deeply seated inside housing
      const lipShadow = ctx.createRadialGradient(0, 0, innerR * 0.72, 0, 0, innerR);
      lipShadow.addColorStop(0, "rgba(0, 0, 0, 0)");
      lipShadow.addColorStop(0.75, "rgba(0, 0, 0, 0.28)");
      lipShadow.addColorStop(1, "rgba(0, 0, 0, 0.88)");
      ctx.fillStyle = lipShadow;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 3. Machined actuator collar & brass pivot pins circling the iris rim
      this._renderActuatorCollar(ctx, outerR, innerR, openAmount, heat);

      // 4. Minimal technical readout tucked beneath the outer housing bezel
      this._renderStatusReadout(ctx, outerR, openAmount, heat);

      ctx.restore();
    }

    _renderOuterSpill(ctx, outerR, innerR, openAmount, heat) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const spillR = outerR * (1.28 + openAmount * 0.55);
      const grad = ctx.createRadialGradient(0, 0, innerR * 0.15, 0, 0, spillR);
      grad.addColorStop(0, `rgba(255, 224, 150, ${clamp(0.18 * heat * openAmount, 0, 0.35)})`);
      grad.addColorStop(0.32, `rgba(255, 148, 42, ${clamp(0.15 * heat, 0, 0.28)})`);
      grad.addColorStop(0.65, `rgba(255, 92, 16, ${clamp(0.065 * heat, 0, 0.16)})`);
      grad.addColorStop(1, "rgba(255, 92, 16, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, spillR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderTungstenCore(ctx, innerR, openAmount, heat, elapsed) {
      // Dark furnace background
      ctx.fillStyle = "#0b0502";
      ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);

      // Primary molten tungsten heat pool
      const coreR = innerR * (0.72 + openAmount * 0.32);
      const coreGrad = ctx.createRadialGradient(0, 0, innerR * 0.04, 0, 0, coreR);
      coreGrad.addColorStop(0, `rgba(255, 250, 228, ${clamp(0.95 * heat, 0, 1)})`);
      coreGrad.addColorStop(0.24, `rgba(255, 206, 98, ${clamp(0.92 * heat, 0, 1)})`);
      coreGrad.addColorStop(0.55, `rgba(255, 118, 22, ${clamp(0.84 * heat, 0, 1)})`);
      coreGrad.addColorStop(0.82, `rgba(130, 34, 6, ${clamp(0.62 * heat, 0, 0.8)})`);
      coreGrad.addColorStop(1, "rgba(18, 6, 2, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating concentric helical tungsten filament coils inside the furnace
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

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

        // Warm amber glow pass
        ctx.strokeStyle = `rgba(255, 138, 30, ${alpha * 0.55})`;
        ctx.lineWidth = width * 2.8;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Hot white-gold filament core pass
        ctx.strokeStyle = `rgba(255, 244, 204, ${alpha})`;
        ctx.lineWidth = width;
        ctx.stroke();
        ctx.restore();
      };

      drawFilamentRing(innerR * 0.56, 22, innerR * 0.055, elapsed * 0.16, 1.5, clamp(0.65 * heat, 0, 0.95));
      drawFilamentRing(innerR * 0.36, 16, innerR * 0.048, -elapsed * 0.28, 1.4, clamp(0.8 * heat, 0, 1));
      drawFilamentRing(innerR * 0.17, 10, innerR * 0.036, elapsed * 0.42, 1.25, clamp(0.9 * heat, 0, 1));

      // Intense central pinpoint glow
      const pinR = innerR * (0.28 + openAmount * 0.14);
      const pinGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, pinR);
      pinGrad.addColorStop(0, `rgba(255, 252, 236, ${clamp(0.85 * heat, 0, 1)})`);
      pinGrad.addColorStop(0.5, `rgba(255, 198, 92, ${clamp(0.32 * heat, 0, 0.6)})`);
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

        ctx.fillStyle = `rgba(255, 224, 146, ${a})`;
        ctx.beginPath();
        ctx.arc(x, y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderIrisBlades(ctx, innerR, openAmount, heat) {
      const count = this.bladeCount;
      const hpR = innerR * 0.96; // Hinge pivot circle near outer edge of recessed well

      // Exact tangent geometry: rotating the blade leading edge by asin(rOpen / hpR)
      // creates a symmetrical central circular/decagonal aperture of radius rOpen.
      const openFrac = lerp(0.08, 0.78, openAmount);
      const rOpen = hpR * openFrac;
      const pivotAngle = Math.asin(clamp(rOpen / hpR, 0.05, 0.95));

      const bladeLen = hpR * 1.56;

      // In Canvas 2D (+y down), rotating by +pivotAngle swings (-1, 0) clockwise (up-left),
      // leaving the central tungsten opening on the +y side and the solid metal blade on the -y side.
      const traceBladePath = () => {
        ctx.beginPath();
        // Start cleanly at hinge pivot (0, 0)
        ctx.moveTo(0, 0);
        // Inner leading edge (faces the glowing tungsten core on the +y side)
        ctx.quadraticCurveTo(
          -bladeLen * 0.48,
          -hpR * 0.045,
          -bladeLen,
          hpR * 0.01
        );
        // Outer curved tail sweeping solidly back over the neighboring blade (-y side)
        ctx.quadraticCurveTo(
          -bladeLen * 0.56,
          -hpR * 0.98,
          hpR * 0.36,
          -hpR * 0.86
        );
        // Return arc hugging outside the hinge rim
        ctx.quadraticCurveTo(hpR * 0.45, -hpR * 0.36, 0, 0);
        ctx.closePath();
      };

      for (let i = 0; i < count; i++) {
        const theta = (Math.PI * 2 * i) / count + this.ringAngle;

        ctx.save();
        ctx.rotate(theta);
        ctx.translate(hpR, 0);
        ctx.rotate(pivotAngle);

        // Soft cast shadow onto the neighboring overlapped blade
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = -2;
        ctx.shadowOffsetY = 2;

        // Machined blackened-steel metallic blade gradient
        const bladeGrad = ctx.createLinearGradient(-bladeLen * 0.9, hpR * 0.04, hpR * 0.1, -hpR * 0.72);
        bladeGrad.addColorStop(0, "#12171f");
        bladeGrad.addColorStop(0.24, "#283342");
        bladeGrad.addColorStop(0.58, "#181f29");
        bladeGrad.addColorStop(1, "#0a0d12");

        traceBladePath();
        ctx.fillStyle = bladeGrad;
        ctx.fill();
        ctx.restore();

        // Crisp dark bevel seam outlining overlapping blade contour
        traceBladePath();
        ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Subtle brushed titanium surface rib line for mechanical craftsmanship
        ctx.strokeStyle = "rgba(155, 185, 218, 0.13)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hpR * 0.12, -hpR * 0.16);
        ctx.quadraticCurveTo(-bladeLen * 0.46, -hpR * 0.24, -bladeLen * 0.78, -hpR * 0.18);
        ctx.stroke();

        // Glowing tungsten-lit chamfer along inner leading edge (facing the furnace core)
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.beginPath();
        ctx.moveTo(-bladeLen * 0.04, -1);
        ctx.quadraticCurveTo(
          -bladeLen * 0.48,
          -hpR * 0.05,
          -bladeLen * 0.95,
          hpR * 0.01
        );
        ctx.strokeStyle = `rgba(255, 138, 32, ${clamp(0.58 * heat, 0.22, 0.92)})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 240, 188, ${clamp(0.8 * heat, 0.28, 0.98)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }
    }

    _renderActuatorCollar(ctx, outerR, innerR, openAmount, heat) {
      const collarR = innerR + (outerR - innerR) * 0.24;

      // Rotating notched brass/steel actuator ring linking the iris blades
      ctx.save();
      ctx.rotate(this.ringAngle);

      ctx.strokeStyle = "rgba(195, 134, 62, 0.46)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, collarR, 0, Math.PI * 2);
      ctx.stroke();

      // Machined grip slots around the actuator ring
      ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
      ctx.lineWidth = 3.2;
      for (let i = 0; i < this.bladeCount; i++) {
        const a = (Math.PI * 2 * i) / this.bladeCount;
        ctx.beginPath();
        ctx.arc(0, 0, collarR, a - 0.08, a + 0.08);
        ctx.stroke();
      }

      // Brass pivot hinge pins aligned to each blade leaf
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

      // Dynamic segmented tungsten openness gauge arcs on outer bezel
      const gaugeR = outerR - 11;
      const arcSpan = Math.PI * 0.42;
      const fillSpan = arcSpan * openAmount;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";

      // Left and right mirrored active heat gauge arcs
      const drawGauge = (startAngle, dir) => {
        ctx.strokeStyle = "rgba(99, 226, 232, 0.14)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, gaugeR, startAngle, startAngle + arcSpan * dir, dir < 0);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 186, 78, ${clamp(0.55 + heat * 0.3, 0.35, 0.95)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, gaugeR, startAngle, startAngle + fillSpan * dir, dir < 0);
        ctx.stroke();
      };

      drawGauge(Math.PI - arcSpan * 0.5, 1);
      drawGauge(-arcSpan * 0.5, 1);
      ctx.restore();

      // Crisp inner aperture bezel edge catching tungsten rim glow
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(255, 174, 68, ${clamp(0.35 * heat, 0.18, 0.72)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, innerR + 0.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _renderStatusReadout(ctx, outerR, openAmount, heat) {
      const pct = Math.round(openAmount * 100);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      ctx.fillStyle = "rgba(242, 232, 214, 0.72)";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText("FILAMENT APERTURE", 0, outerR + 12);

      ctx.fillStyle = `rgba(255, 184, 88, ${clamp(0.62 * heat, 0.4, 0.9)})`;
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(`IRIS ${String(pct).padStart(2, "0")}% // CHAMBER 01`, 0, outerR + 28);
      ctx.restore();
    }
  }

  window.TungstenAperture = TungstenAperture;
})();
