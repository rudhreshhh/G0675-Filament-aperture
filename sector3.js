"use strict";

/**
 * Sector 03 — Interconnected Reactor Nexus (Final Laboratory)
 * - Four interconnected sub-chambers linked by glowing corridor archways
 *   around a central dark-alloy reactor nexus.
 * - Hybrid violet-cyan plasma & molten amber tungsten tube arrays,
 *   overhead bus conduits, perspective floor channels, and live flicker.
 * - Static architecture is cached to an offscreen canvas for smooth 60 FPS.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  class NexusBackground {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.offscreen = document.createElement("canvas");
      this.offCtx = this.offscreen.getContext("2d");
      this.layout = null;
      this.motes = [];
    }

    resize(width, height, dpr) {
      this.width = width;
      this.height = height;
      this.dpr = dpr;

      this.offscreen.width = Math.max(1, Math.floor(width * dpr));
      this.offscreen.height = Math.max(1, Math.floor(height * dpr));
      this.offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.layout = this._buildLayout(width, height);
      this._initMotes();
      this._bakeStaticLayer();
    }

    _buildLayout(w, h) {
      const rand = mulberry32(Math.round(w * 23 + h * 13 + 777));
      const cx = w * 0.5;
      const cy = h * 0.48;
      const ceilingY = clamp(h * 0.1, 56, 100);
      const floorY = clamp(h * 0.86, h - 135, h - 60);
      const spanH = Math.max(240, floorY - ceilingY);

      const apertureOuterR = clamp(Math.min(w * 0.18, spanH * 0.34), 92, 190);
      const apertureInnerR = apertureOuterR * 0.72;

      // Interconnected 4-room divider coordinates
      const divOffsetX = clamp(w * 0.18, 120, 260);
      const leftPierX = cx - divOffsetX;
      const rightPierX = cx + divOffsetX;
      const gapHalfH = clamp(spanH * 0.18, 56, 98);
      const hSplitY = cy;

      // Glowing tube arrays positioned inside all 4 interconnected rooms
      const tubes = [
        { x: leftPierX * 0.45, y: ceilingY + 24, w: 18, h: spanH * 0.32, color: "violet", phase: rand() * 6, speed: 2.2 },
        { x: rightPierX + (w - rightPierX) * 0.55, y: ceilingY + 24, w: 18, h: spanH * 0.32, color: "amber", phase: rand() * 6, speed: 2.5 },
        { x: leftPierX * 0.45, y: floorY - spanH * 0.36, w: 18, h: spanH * 0.32, color: "cyan", phase: rand() * 6, speed: 2.0 },
        { x: rightPierX + (w - rightPierX) * 0.55, y: floorY - spanH * 0.36, w: 18, h: spanH * 0.32, color: "violet", phase: rand() * 6, speed: 2.8 },
        { x: leftPierX, y: ceilingY + 20, w: 14, h: 68, color: "amber", phase: rand() * 6, speed: 3.1 },
        { x: rightPierX, y: ceilingY + 20, w: 14, h: 68, color: "cyan", phase: rand() * 6, speed: 2.7 },
      ];

      return {
        sector: 3,
        cx,
        cy,
        ceilingY,
        floorY,
        hSplitY,
        leftPierX,
        rightPierX,
        gapHalfH,
        apertureOuterR,
        apertureInnerR,
        tubes,
      };
    }

    _initMotes() {
      const { width: w, height: h } = this;
      const rand = mulberry32(31415);
      const count = clamp(Math.floor((w * h) / 20000), 40, 100);
      this.motes = [];
      for (let i = 0; i < count; i++) {
        this.motes.push({
          x: rand() * w,
          y: rand() * h,
          r: 0.9 + rand() * 1.9,
          vx: (rand() - 0.5) * 12,
          vy: -10 - rand() * 18,
          alpha: 0.16 + rand() * 0.38,
          phase: rand() * Math.PI * 2,
          kind: i % 3 === 0 ? "violet" : i % 3 === 1 ? "cyan" : "amber",
        });
      }
    }

    _bakeStaticLayer() {
      const ctx = this.offCtx;
      const { width: w, height: h } = this;
      const L = this.layout;

      ctx.save();

      // Deep obsidian-violet reactor nexus background
      const bg = ctx.createRadialGradient(L.cx, L.cy, 40, L.cx, L.cy, Math.max(w, h) * 0.8);
      bg.addColorStop(0, "#191326");
      bg.addColorStop(0.45, "#0d0f1a");
      bg.addColorStop(0.85, "#06070d");
      bg.addColorStop(1, "#030408");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid plates
      ctx.strokeStyle = "rgba(130, 120, 195, 0.055)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, L.ceilingY);
        ctx.lineTo(x, L.floorY);
        ctx.stroke();
      }
      for (let y = L.ceilingY; y < L.floorY; y += 54) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Draw 4 interconnected recessed sub-rooms
      const rooms = [
        { x: 24, y: L.ceilingY + 14, w: L.leftPierX - 38, h: L.hSplitY - L.ceilingY - 34, label: "RM-01 · ION" },
        { x: L.rightPierX + 14, y: L.ceilingY + 14, w: w - L.rightPierX - 38, h: L.hSplitY - L.ceilingY - 34, label: "RM-02 · TUNGSTEN" },
        { x: 24, y: L.hSplitY + 20, w: L.leftPierX - 38, h: L.floorY - L.hSplitY - 34, label: "RM-03 · RELAY" },
        { x: L.rightPierX + 14, y: L.hSplitY + 20, w: w - L.rightPierX - 38, h: L.floorY - L.hSplitY - 34, label: "RM-04 · CAPACITOR" },
      ];

      for (const rm of rooms) {
        if (rm.w < 40 || rm.h < 40) continue;
        drawRoundedRect(ctx, rm.x, rm.y, rm.w, rm.h, 8);
        ctx.fillStyle = "rgba(10, 14, 24, 0.55)";
        ctx.fill();
        ctx.strokeStyle = "rgba(148, 128, 224, 0.2)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = "rgba(182, 174, 232, 0.28)";
        ctx.font = "600 9px ui-monospace, monospace";
        ctx.fillText(rm.label, rm.x + 12, rm.y + 18);
      }

      // Glowing corridor floor channels interconnecting all 4 rooms through the center
      ctx.save();
      ctx.strokeStyle = "rgba(168, 130, 255, 0.22)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, L.cy);
      ctx.lineTo(w, L.cy);
      ctx.moveTo(L.cx, L.ceilingY);
      ctx.lineTo(L.cx, L.floorY);
      ctx.stroke();
      ctx.restore();

      // Overhead heavy manifold girder
      const ceilGrad = ctx.createLinearGradient(0, 0, 0, L.ceilingY);
      ceilGrad.addColorStop(0, "#04050a");
      ceilGrad.addColorStop(1, "#1e1a2e");
      ctx.fillStyle = ceilGrad;
      ctx.fillRect(0, 0, w, L.ceilingY);

      ctx.fillStyle = "#36304f";
      ctx.fillRect(0, L.ceilingY - 6, w, 6);

      // Lower steel deck sill
      const flGrad = ctx.createLinearGradient(0, L.floorY, 0, h);
      flGrad.addColorStop(0, "#1d1a2c");
      flGrad.addColorStop(1, "#05060b");
      ctx.fillStyle = flGrad;
      ctx.fillRect(0, L.floorY, w, h - L.floorY);

      ctx.fillStyle = "#3a3352";
      ctx.fillRect(0, L.floorY, w, 5);

      ctx.restore();
    }

    update(dt) {
      const { width: w, height: h } = this;
      if (!w || !h) return;
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -10) {
          m.y = h + 10;
          m.x = ((m.x % w) + w) % w;
        }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;
      }
    }

    render(ctx, elapsed, pointerParallax) {
      const { width: w, height: h, layout: L } = this;
      if (!L) return;
      const px = pointerParallax ? pointerParallax.x : 0;
      const py = pointerParallax ? pointerParallax.y : 0;

      ctx.drawImage(this.offscreen, 0, 0, w, h);

      // Glowing multi-room plasma & tungsten tubes
      for (const t of L.tubes) {
        const level = 0.85 + Math.sin(elapsed * t.speed + t.phase) * 0.14;
        const glowColor =
          t.color === "violet"
            ? "168, 120, 255"
            : t.color === "cyan"
              ? "99, 226, 232"
              : "255, 186, 78";

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(
          t.x,
          t.y + t.h * 0.5,
          2,
          t.x,
          t.y + t.h * 0.5,
          Math.max(t.w * 3.8, 58)
        );
        g.addColorStop(0, `rgba(${glowColor}, ${0.28 * level})`);
        g.addColorStop(0.55, `rgba(${glowColor}, ${0.1 * level})`);
        g.addColorStop(1, `rgba(${glowColor}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(t.x, t.y + t.h * 0.5, Math.max(t.w * 3.8, 58), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        drawRoundedRect(ctx, t.x - t.w * 0.5, t.y, t.w, t.h, t.w * 0.5);
        ctx.fillStyle = "rgba(10, 12, 22, 0.85)";
        ctx.fill();
        ctx.strokeStyle = `rgba(${glowColor}, 0.52)`;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(${glowColor}, ${0.82 * level})`;
        ctx.lineWidth = Math.max(2.4, t.w * 0.24);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(t.x, t.y + 8);
        ctx.lineTo(t.x, t.y + t.h - 8);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 250, 255, ${0.88 * level})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // Drifting ionized particles
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const m of this.motes) {
        const tw = 0.55 + 0.45 * Math.sin(elapsed * 2.5 + m.phase);
        ctx.fillStyle =
          m.kind === "violet"
            ? `rgba(178, 132, 255, ${m.alpha * tw})`
            : m.kind === "cyan"
              ? `rgba(110, 238, 246, ${m.alpha * tw})`
              : `rgba(255, 198, 108, ${m.alpha * tw})`;
        ctx.beginPath();
        ctx.arc(m.x + px * 0.45, m.y + py * 0.3, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  window.NexusBackground = NexusBackground;
})();
