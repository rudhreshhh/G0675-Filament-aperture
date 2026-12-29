"use strict";

/**
 * Chamber 02 — Split-Lane Containment Array Laboratory Background
 * - Distinct cryo-slate steel & copper-bronze architectural palette.
 * - Multi-bay split-lane layout with reinforced divider piers, recessed far
 *   observation windows showing deep coolant silos, suspended catwalk bridges,
 *   overhead dual-rail manifold piping with valve wheels, hybrid cyan plasma /
 *   amber tungsten tube arrays, and twin floor lane channels.
 * - Caches static architecture to an offscreen canvas for smooth 60 FPS rendering.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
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

  function cubicPoint(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    return {
      x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
      y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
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

  function drawRivet(ctx, x, y, radius = 1.6) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
    ctx.beginPath();
    ctx.arc(x + 0.6, y + 0.7, radius, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.35,
      0.2,
      x,
      y,
      radius
    );
    grad.addColorStop(0, "#5c7088");
    grad.addColorStop(0.6, "#243040");
    grad.addColorStop(1, "#101720");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function createSteelPattern(seed) {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tctx = tile.getContext("2d");
    const rand = mulberry32(seed);

    for (let i = 0; i < 220; i++) {
      const x = rand() * tile.width;
      const y = rand() * tile.height;
      const len = 14 + rand() * 72;
      tctx.fillStyle =
        rand() > 0.5
          ? `rgba(150, 200, 232, ${0.012 + rand() * 0.018})`
          : `rgba(0, 0, 0, ${0.035 + rand() * 0.045})`;
      tctx.fillRect(x, y, len, 1);
      if (x + len > tile.width) tctx.fillRect(0, y, x + len - tile.width, 1);
    }

    // Subtle hexagonal micro-mesh embossing hint
    tctx.strokeStyle = "rgba(120, 165, 198, 0.022)";
    tctx.lineWidth = 1;
    for (let y = 0; y < 160; y += 32) {
      for (let x = 0; x < 160; x += 32) {
        tctx.strokeRect(x + 2, y + 2, 28, 28);
      }
    }
    return tile;
  }

  class SplitLaneBackground {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.offscreen = document.createElement("canvas");
      this.offCtx = this.offscreen.getContext("2d");
      this.metalTile = createSteelPattern(8821);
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
      const rand = mulberry32(Math.round(w * 17 + h * 11 + 4401));
      const compact = w < 820;
      const cx = w * 0.5;
      const cy = h * 0.45;
      const ceilingY = clamp(h * 0.11, 56, 110);
      const floorY = clamp(h * 0.80, h - 180, h - 80);

      const apertureOuterR = clamp(Math.min(w * 0.21, (floorY - ceilingY) * 0.42), 104, 232);
      const apertureInnerR = apertureOuterR * 0.72;

      // Split-lane divider pier positions flanking central aperture core
      const laneOffset = clamp(w * 0.255, apertureOuterR + 48, 360);
      const pierW = compact ? 22 : 34;
      const leftPierX = cx - laneOffset;
      const rightPierX = cx + laneOffset;
      const gapHalfH = clamp((floorY - ceilingY) * 0.16, 60, 108);

      // Suspended upper mezzanine catwalk elevation
      const catwalkY = ceilingY + clamp((floorY - ceilingY) * 0.24, 96, 148);

      // Deep observation windows recessed inside left and right outer lanes
      const outerPad = compact ? 18 : 34;
      const leftWinW = Math.max(70, leftPierX - pierW * 0.5 - outerPad * 1.8);
      const rightWinW = leftWinW;
      const winTop = catwalkY + 18;
      const winH = Math.max(120, floorY - winTop - 52);

      const windows = [
        { x: outerPad, y: winTop, w: leftWinW, h: winH, side: -1 },
        { x: w - outerPad - rightWinW, y: winTop, w: rightWinW, h: winH, side: 1 },
      ];

      // Hybrid tube columns: cyan ionization rods in outer lanes + amber tungsten coils on divider piers
      const tubes = [];
      for (const win of windows) {
        const rodX = win.side < 0 ? win.x + 24 : win.x + win.w - 24;
        tubes.push({
          x: rodX,
          y: win.y + 14,
          w: compact ? 14 : 20,
          h: win.h - 28,
          kind: "cyan",
          phase: rand() * Math.PI * 2,
          speed: 2.0 + rand() * 2.2,
        });
        if (!compact && win.w > 150) {
          const rod2X = win.side < 0 ? win.x + win.w - 24 : win.x + 24;
          tubes.push({
            x: rod2X,
            y: win.y + 28,
            w: 16,
            h: win.h - 56,
            kind: "cyan",
            phase: rand() * Math.PI * 2,
            speed: 2.6 + rand() * 1.9,
          });
        }
      }

      // Warm tungsten filament collector tubes mounted along upper & lower divider pier faces
      const pierList = [leftPierX, rightPierX];
      for (let i = 0; i < pierList.length; i++) {
        const px = pierList[i];
        tubes.push(
          {
            x: px,
            y: ceilingY + 18,
            w: compact ? 12 : 16,
            h: Math.max(52, cy - gapHalfH - ceilingY - 34),
            kind: "amber",
            phase: rand() * Math.PI * 2,
            speed: 3.1 + rand() * 2.4,
          },
          {
            x: px,
            y: cy + gapHalfH + 16,
            w: compact ? 12 : 16,
            h: Math.max(52, floorY - (cy + gapHalfH) - 28),
            kind: "amber",
            phase: rand() * Math.PI * 2,
            speed: 2.8 + rand() * 2.2,
          }
        );
      }

      // Cross-lane overhead high-voltage cables
      const cables = [
        {
          p0: { x: leftPierX, y: ceilingY + 20 },
          p1: { x: lerp(leftPierX, cx, 0.4), y: ceilingY + 88 },
          p2: { x: cx - apertureOuterR * 0.9, y: cy - apertureOuterR * 0.96 },
          p3: { x: cx - apertureOuterR * 0.62, y: cy - apertureOuterR * 0.72 },
          color: "#63e2e8",
          thickness: 4.5,
          speed: 0.24,
          phase: 0.12,
        },
        {
          p0: { x: rightPierX, y: ceilingY + 20 },
          p1: { x: lerp(rightPierX, cx, 0.4), y: ceilingY + 94 },
          p2: { x: cx + apertureOuterR * 0.9, y: cy - apertureOuterR * 0.96 },
          p3: { x: cx + apertureOuterR * 0.62, y: cy - apertureOuterR * 0.72 },
          color: "#ffae48",
          thickness: 4.5,
          speed: 0.22,
          phase: 0.58,
        },
        {
          p0: { x: outerPad + 14, y: catwalkY + 4 },
          p1: { x: lerp(outerPad, leftPierX, 0.5), y: catwalkY + 58 },
          p2: { x: leftPierX - 24, y: catwalkY + 42 },
          p3: { x: leftPierX, y: catwalkY + 8 },
          color: "#63e2e8",
          thickness: 3.2,
          speed: 0.28,
          phase: 0.34,
        },
        {
          p0: { x: w - outerPad - 14, y: catwalkY + 4 },
          p1: { x: lerp(w - outerPad, rightPierX, 0.5), y: catwalkY + 58 },
          p2: { x: rightPierX + 24, y: catwalkY + 42 },
          p3: { x: rightPierX, y: catwalkY + 8 },
          color: "#ffae48",
          thickness: 3.2,
          speed: 0.26,
          phase: 0.77,
        },
      ];

      // Compact telemetry monitors mounted near lower lane sills
      const consoles = [
        { x: outerPad + 10, y: floorY - 56, w: Math.min(128, leftWinW - 20), h: 46, accent: "cyan", phase: 0.4 },
        { x: w - outerPad - 10 - Math.min(128, rightWinW - 20), y: floorY - 56, w: Math.min(128, rightWinW - 20), h: 46, accent: "amber", phase: 2.1 },
      ];

      return {
        sector: 2,
        cx,
        cy,
        ceilingY,
        floorY,
        catwalkY,
        leftPierX,
        rightPierX,
        pierW,
        gapHalfH,
        apertureOuterR,
        apertureInnerR,
        windows,
        tubes,
        cables,
        consoles,
        compact,
      };
    }

    _initMotes() {
      const { width: w, height: h } = this;
      const rand = mulberry32(9912);
      const count = clamp(Math.floor((w * h) / 21000), 36, 94);
      this.motes = [];
      for (let i = 0; i < count; i++) {
        this.motes.push({
          x: rand() * w,
          y: rand() * h,
          r: 0.8 + rand() * 1.8,
          vx: (rand() - 0.5) * 10,
          vy: -8 - rand() * 18,
          alpha: 0.14 + rand() * 0.36,
          phase: rand() * Math.PI * 2,
          cyan: rand() > 0.38,
        });
      }
    }

    _bakeStaticLayer() {
      const ctx = this.offCtx;
      const { width: w, height: h } = this;
      const L = this.layout;
      const rand = mulberry32(5102);

      ctx.save();

      // 1. Deep cryo-slate chamber gradient
      const bg = ctx.createRadialGradient(
        L.cx,
        L.cy,
        L.apertureInnerR * 0.4,
        L.cx,
        L.cy,
        Math.max(w, h) * 0.82
      );
      bg.addColorStop(0, "#121d2b");
      bg.addColorStop(0.42, "#0b131e");
      bg.addColorStop(0.82, "#060a10");
      bg.addColorStop(1, "#030508");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. Tiled steel texture
      const pattern = ctx.createPattern(this.metalTile, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, L.floorY);
      }

      // 3. Structural rear bulkhead plates (tighter industrial rhythm than Chamber 01)
      const cols = L.compact ? 8 : 14;
      const rows = 6;
      const pw = w / cols;
      const ph = (L.floorY - L.ceilingY) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = c * pw;
          const py = L.ceilingY + r * ph;
          const shift = Math.round((rand() - 0.5) * 8);
          ctx.fillStyle = `rgba(${16 + shift}, ${25 + shift}, ${36 + shift}, 0.46)`;
          ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
          ctx.strokeStyle = "rgba(0, 0, 0, 0.72)";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
          ctx.strokeStyle = "rgba(110, 170, 210, 0.065)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 3, py + ph - 3);
          ctx.lineTo(px + 3, py + 3);
          ctx.lineTo(px + pw - 3, py + 3);
          ctx.stroke();
        }
      }

      // 4. Recessed deep observation windows with distant coolant silos
      for (const win of L.windows) {
        this._drawObservationWindow(ctx, win);
      }

      // 5. Suspended mezzanine catwalk bridges spanning left & right split lanes
      this._drawCatwalkBridge(ctx, 0, L.leftPierX, L.catwalkY);
      this._drawCatwalkBridge(ctx, L.rightPierX, w, L.catwalkY);

      // 6. Reinforced vertical split-lane divider piers (with center crossover arch gap)
      this._drawDividerPier(ctx, L.leftPierX, L.pierW, L.ceilingY, L.floorY, L.cy, L.gapHalfH, -1);
      this._drawDividerPier(ctx, L.rightPierX, L.pierW, L.ceilingY, L.floorY, L.cy, L.gapHalfH, 1);

      // 7. Central armored aperture bulkhead (upgraded twin-ring hexadecagonal housing)
      this._drawApertureHousing(ctx, L);

      // 8. Overhead dual-rail manifold piping with valve wheels & cross-trusses
      this._drawOverheadManifold(ctx, w, L);

      // 9. Perspective split-lane floor deck with dual color-coded lane trenches
      this._drawSplitLaneFloor(ctx, w, h, L);

      // 10. Console housings
      for (const c of L.consoles) {
        if (c.w < 60) continue;
        drawRoundedRect(ctx, c.x, c.y, c.w, c.h, 5);
        ctx.fillStyle = "#090f16";
        ctx.fill();
        ctx.strokeStyle = c.accent === "cyan" ? "rgba(99, 226, 232, 0.36)" : "rgba(255, 174, 72, 0.36)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawObservationWindow(ctx, win) {
      ctx.save();
      drawRoundedRect(ctx, win.x, win.y, win.w, win.h, 8);
      const deepGrad = ctx.createLinearGradient(win.x, win.y, win.x, win.y + win.h);
      deepGrad.addColorStop(0, "#05101b");
      deepGrad.addColorStop(0.5, "#030a12");
      deepGrad.addColorStop(1, "#061522");
      ctx.fillStyle = deepGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();

      // Distant coolant silos / dark cylindrical tanks behind thick glass
      const tankCount = Math.max(2, Math.floor(win.w / 62));
      const slot = win.w / tankCount;
      for (let i = 0; i < tankCount; i++) {
        const tx = win.x + slot * (i + 0.5);
        const tw = Math.min(34, slot * 0.62);
        const tg = ctx.createLinearGradient(tx - tw * 0.5, 0, tx + tw * 0.5, 0);
        tg.addColorStop(0, "#040b12");
        tg.addColorStop(0.32, "#122b3f");
        tg.addColorStop(0.6, "#091826");
        tg.addColorStop(1, "#02060b");
        ctx.fillStyle = tg;
        ctx.fillRect(tx - tw * 0.5, win.y + 8, tw, win.h - 12);

        // Glass fluid measurement ticks
        ctx.strokeStyle = "rgba(99, 226, 232, 0.16)";
        ctx.lineWidth = 1;
        for (let ty = win.y + 24; ty < win.y + win.h - 18; ty += 18) {
          ctx.beginPath();
          ctx.moveTo(tx - tw * 0.35, ty);
          ctx.lineTo(tx + tw * 0.35, ty);
          ctx.stroke();
        }
      }

      // Faint background horizon gantry line
      ctx.strokeStyle = "rgba(85, 165, 200, 0.12)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(win.x, win.y + win.h * 0.52);
      ctx.lineTo(win.x + win.w, win.y + win.h * 0.52);
      ctx.stroke();

      // Diagonal protective glass reflection streak
      ctx.fillStyle = "rgba(170, 225, 250, 0.045)";
      ctx.beginPath();
      ctx.moveTo(win.x + win.w * 0.12, win.y);
      ctx.lineTo(win.x + win.w * 0.32, win.y);
      ctx.lineTo(win.x + win.w * 0.08, win.y + win.h);
      ctx.lineTo(win.x - win.w * 0.12, win.y + win.h);
      ctx.closePath();
      ctx.fill();

      // Heavy structural window mullion bars
      ctx.strokeStyle = "#16202e";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(win.x, win.y + win.h * 0.5);
      ctx.lineTo(win.x + win.w, win.y + win.h * 0.5);
      ctx.stroke();

      ctx.restore();

      // Outer beveled steel window frame
      drawRoundedRect(ctx, win.x, win.y, win.w, win.h, 8);
      ctx.strokeStyle = "#2b3b4e";
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    _drawCatwalkBridge(ctx, x1, x2, y) {
      const w = x2 - x1;
      if (w < 20) return;

      ctx.save();

      // Truss support diagonals beneath catwalk
      ctx.strokeStyle = "rgba(28, 42, 58, 0.85)";
      ctx.lineWidth = 2.6;
      const step = 36;
      ctx.beginPath();
      for (let x = x1; x < x2 - step * 0.5; x += step) {
        ctx.moveTo(x, y + 12);
        ctx.lineTo(Math.min(x2, x + step * 0.5), y + 2);
        ctx.lineTo(Math.min(x2, x + step), y + 12);
      }
      ctx.stroke();

      // Steel handrail stanchions
      ctx.strokeStyle = "#3c526b";
      ctx.lineWidth = 1.6;
      for (let x = x1 + 14; x < x2 - 8; x += 42) {
        ctx.beginPath();
        ctx.moveTo(x, y - 16);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x1, y - 16);
      ctx.lineTo(x2, y - 16);
      ctx.moveTo(x1, y - 8);
      ctx.lineTo(x2, y - 8);
      ctx.stroke();

      // Main catwalk deck beam
      const deckGrad = ctx.createLinearGradient(0, y, 0, y + 13);
      deckGrad.addColorStop(0, "#465e78");
      deckGrad.addColorStop(0.35, "#1b2736");
      deckGrad.addColorStop(1, "#080d14");
      ctx.fillStyle = deckGrad;
      ctx.fillRect(x1, y, w, 13);

      // Subtle underside clearance indicator strip
      ctx.fillStyle = "rgba(99, 226, 232, 0.25)";
      for (let x = x1 + 22; x < x2 - 20; x += 58) {
        ctx.fillRect(x, y + 11, 16, 2);
      }

      ctx.restore();
    }

    _drawDividerPier(ctx, px, pierW, ceilY, floorY, cy, gapHalfH) {
      const drawSegment = (topY, botY) => {
        const h = botY - topY;
        if (h < 18) return;
        const x = px - pierW * 0.5;

        const g = ctx.createLinearGradient(x, 0, x + pierW, 0);
        g.addColorStop(0, "#0b1118");
        g.addColorStop(0.24, "#314256");
        g.addColorStop(0.5, "#182230");
        g.addColorStop(0.78, "#3a4b5f");
        g.addColorStop(1, "#080d13");
        ctx.fillStyle = g;
        ctx.fillRect(x, topY, pierW, h);

        ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, topY, pierW, h);

        // Bolted end cap flange near the crossover arch gap
        for (const fy of [topY + 6, botY - 6]) {
          ctx.fillStyle = "#48586b";
          ctx.fillRect(x - 4, fy - 4, pierW + 8, 8);
          drawRivet(ctx, x - 1, fy, 1.5);
          drawRivet(ctx, x + pierW + 1, fy, 1.5);
        }

        // Hazard amber notch marks at arch lip
        ctx.fillStyle = "rgba(255, 174, 68, 0.42)";
        ctx.fillRect(x + 3, topY + 11, pierW - 6, 3);
        ctx.fillRect(x + 3, botY - 14, pierW - 6, 3);
      };

      drawSegment(ceilY, cy - gapHalfH);
      drawSegment(cy + gapHalfH, floorY);
    }

    _drawApertureHousing(ctx, L) {
      const { cx, cy, apertureOuterR: outerR, apertureInnerR: innerR } = L;
      ctx.save();
      ctx.translate(cx, cy);

      // Hexadecagonal heavy containment plate
      const plateR = outerR * 1.16;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + Math.PI / 12;
        const x = Math.cos(a) * plateR;
        const y = Math.sin(a) * plateR;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const pg = ctx.createRadialGradient(-plateR * 0.25, -plateR * 0.25, innerR * 0.5, 0, 0, plateR);
      pg.addColorStop(0, "#1c2a3a");
      pg.addColorStop(0.68, "#0f1722");
      pg.addColorStop(1, "#070b12");
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Twin-ring machined steel & cyan-accent bezel
      const rg = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      rg.addColorStop(0, "#3b5066");
      rg.addColorStop(0.3, "#1a2533");
      rg.addColorStop(0.65, "#2f4155");
      rg.addColorStop(1, "#121a24");
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      ctx.fillStyle = rg;
      ctx.fill();

      ctx.strokeStyle = "rgba(99, 226, 232, 0.28)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 4, 0, Math.PI * 2);
      ctx.stroke();

      // Dark inner well for animated tungsten iris
      const wg = ctx.createRadialGradient(0, 0, innerR * 0.08, 0, 0, innerR);
      wg.addColorStop(0, "#0b1118");
      wg.addColorStop(1, "#020407");
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();

      // Outer ring rivets
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        drawRivet(ctx, Math.cos(a) * ((outerR + innerR) * 0.5 + 8), Math.sin(a) * ((outerR + innerR) * 0.5 + 8), 2.2);
      }
      ctx.restore();
    }

    _drawOverheadManifold(ctx, w, L) {
      const cy = L.ceilingY;
      const g = ctx.createLinearGradient(0, 0, 0, cy);
      g.addColorStop(0, "#020408");
      g.addColorStop(0.75, "#0a121c");
      g.addColorStop(1, "#1a2838");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, cy);

      // Triple parallel coolant & copper power pipes
      const pipes = [
        { y: cy * 0.22, h: 10, hi: "#3c5872", lo: "#0d1620" },
        { y: cy * 0.45, h: 8, hi: "#2e7f8c", lo: "#081c22" },
        { y: cy * 0.66, h: 7, hi: "#915d2c", lo: "#211408" },
      ];
      for (const p of pipes) {
        const pg = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        pg.addColorStop(0, p.lo);
        pg.addColorStop(0.35, p.hi);
        pg.addColorStop(1, "#04060a");
        ctx.fillStyle = pg;
        ctx.fillRect(0, p.y, w, p.h);
      }

      // Red/copper valve wheels mounted over split divider piers
      for (const vx of [L.leftPierX, L.rightPierX]) {
        ctx.save();
        ctx.strokeStyle = "#b5482f";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(vx, cy * 0.52, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(vx - 10, cy * 0.52);
        ctx.lineTo(vx + 10, cy * 0.52);
        ctx.moveTo(vx, cy * 0.52 - 10);
        ctx.lineTo(vx, cy * 0.52 + 10);
        ctx.stroke();
        ctx.restore();
      }

      // Heavy bottom girder lip
      const beam = ctx.createLinearGradient(0, cy - 8, 0, cy + 6);
      beam.addColorStop(0, "#101a26");
      beam.addColorStop(0.4, "#3b5066");
      beam.addColorStop(1, "#060a10");
      ctx.fillStyle = beam;
      ctx.fillRect(0, cy - 7, w, 13);
    }

    _drawSplitLaneFloor(ctx, w, h, L) {
      const fy = L.floorY;
      const fh = h - fy;

      const fg = ctx.createLinearGradient(0, fy, 0, h);
      fg.addColorStop(0, "#131f2d");
      fg.addColorStop(0.28, "#0b121b");
      fg.addColorStop(1, "#04060a");
      ctx.fillStyle = fg;
      ctx.fillRect(0, fy, w, fh);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, fy, w, fh);
      ctx.clip();

      // Perspective deck grid converging toward central vanishing point
      ctx.strokeStyle = "rgba(110, 175, 215, 0.085)";
      ctx.lineWidth = 1.2;
      for (let i = -18; i <= 18; i++) {
        const bx = L.cx + i * (w / 10);
        ctx.beginPath();
        ctx.moveTo(L.cx + (bx - L.cx) * 0.24, fy);
        ctx.lineTo(bx, h);
        ctx.stroke();
      }
      for (let i = 1; i <= 8; i++) {
        const y = fy + Math.pow(i / 8, 1.7) * fh;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Dual color-coded split lane floor trenches (left amber, right cyan)
      const drawLaneTrench = (topX, botX, color) => {
        ctx.beginPath();
        ctx.moveTo(topX - 18, fy);
        ctx.lineTo(topX + 18, fy);
        ctx.lineTo(botX + 34, h);
        ctx.lineTo(botX - 34, h);
        ctx.closePath();
        ctx.fillStyle = "rgba(3, 6, 10, 0.72)";
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      };
      drawLaneTrench(L.leftPierX, L.leftPierX - 48, "rgba(255, 168, 68, 0.28)");
      drawLaneTrench(L.rightPierX, L.rightPierX + 48, "rgba(99, 226, 232, 0.28)");

      ctx.restore();

      // Threshold sill plate
      const sill = ctx.createLinearGradient(0, fy - 4, 0, fy + 6);
      sill.addColorStop(0, "#41566c");
      sill.addColorStop(1, "#070b11");
      ctx.fillStyle = sill;
      ctx.fillRect(0, fy - 4, w, 10);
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

      // 1. Pre-baked split-lane metallic laboratory architecture
      ctx.drawImage(this.offscreen, 0, 0, w, h);

      // 2. Hybrid plasma & tungsten tubes + floor reflection pools
      for (const t of L.tubes) {
        const level = 0.85 + Math.sin(elapsed * t.speed + t.phase) * 0.14;
        this._renderTube(ctx, t, level);
      }

      // 3. Cross-lane high-voltage cables with moving energy pulses
      this._renderCables(ctx, L, elapsed, px * 0.2, py * 0.14);

      // 4. Sweeping catwalk clearance beacons
      this._renderBeacons(ctx, L, elapsed);

      // 5. Dual telemetry CRT monitors
      for (const c of L.consoles) {
        if (c.w >= 60) this._renderConsole(ctx, c, elapsed);
      }

      // 6. Drifting cryo & tungsten motes
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const m of this.motes) {
        const tw = 0.55 + 0.45 * Math.sin(elapsed * 2.4 + m.phase);
        ctx.fillStyle = m.cyan
          ? `rgba(118, 236, 248, ${m.alpha * tw})`
          : `rgba(255, 196, 108, ${m.alpha * tw})`;
        ctx.beginPath();
        ctx.arc(m.x + px * 0.5, m.y + py * 0.35, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 7. Chamber vignette
      const vig = ctx.createRadialGradient(
        L.cx,
        L.cy,
        L.apertureOuterR * 0.82,
        L.cx,
        L.cy,
        Math.max(w, h) * 0.8
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(0.7, "rgba(2, 5, 10, 0.22)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.76)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    _renderTube(ctx, t, level) {
      const isCyan = t.kind === "cyan";
      const left = t.x - t.w * 0.5;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloR = Math.max(t.w * 3.4, 52);
      const midY = t.y + t.h * 0.5;
      const halo = ctx.createRadialGradient(t.x, midY, 2, t.x, midY, haloR);
      if (isCyan) {
        halo.addColorStop(0, `rgba(120, 242, 250, ${0.24 * level})`);
        halo.addColorStop(0.55, `rgba(38, 178, 204, ${0.1 * level})`);
        halo.addColorStop(1, "rgba(38, 178, 204, 0)");
      } else {
        halo.addColorStop(0, `rgba(255, 198, 96, ${0.26 * level})`);
        halo.addColorStop(0.55, `rgba(255, 118, 24, ${0.1 * level})`);
        halo.addColorStop(1, "rgba(255, 118, 24, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(t.x, midY, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glass tube cylinder
      ctx.save();
      drawRoundedRect(ctx, left, t.y, t.w, t.h, t.w * 0.5);
      ctx.fillStyle = isCyan ? "rgba(8, 26, 36, 0.85)" : "rgba(32, 18, 8, 0.85)";
      ctx.fill();
      ctx.strokeStyle = isCyan ? "rgba(130, 232, 244, 0.42)" : "rgba(255, 198, 118, 0.38)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Inner glowing filament / ionization rod core
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = isCyan
        ? `rgba(110, 240, 248, ${0.78 * level})`
        : `rgba(255, 186, 78, ${0.8 * level})`;
      ctx.lineWidth = Math.max(2.6, t.w * 0.24);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + 8);
      ctx.lineTo(t.x, t.y + t.h - 8);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 252, 240, ${0.9 * level})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _renderCables(ctx, L, elapsed, ox, oy) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.lineCap = "round";
      for (const c of L.cables) {
        ctx.strokeStyle = "#101822";
        ctx.lineWidth = c.thickness + 1.5;
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y);
        ctx.bezierCurveTo(c.p1.x, c.p1.y, c.p2.x, c.p2.y, c.p3.x, c.p3.y);
        ctx.stroke();

        const t = (elapsed * c.speed + c.phase) % 1;
        const p = cubicPoint(c.p0, c.p1, c.p2, c.p3, t);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, c.thickness * 3.5);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.3, c.color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, c.thickness * 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    _renderBeacons(ctx, L, elapsed) {
      const pulseL = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(elapsed * 2.2)), 2);
      const pulseR = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(elapsed * 2.2 + Math.PI)), 2);

      const drawPip = (x, y, color, alpha) => {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      drawPip(L.leftPierX, L.cy - L.gapHalfH - 4, "#ffae48", pulseL);
      drawPip(L.leftPierX, L.cy + L.gapHalfH + 4, "#63e2e8", pulseR);
      drawPip(L.rightPierX, L.cy - L.gapHalfH - 4, "#63e2e8", pulseR);
      drawPip(L.rightPierX, L.cy + L.gapHalfH + 4, "#ffae48", pulseL);
    }

    _renderConsole(ctx, c, elapsed) {
      const color = c.accent === "cyan" ? "#63e2e8" : "#ffb854";
      ctx.save();
      drawRoundedRect(ctx, c.x + 6, c.y + 6, c.w - 12, c.h - 12, 3);
      ctx.clip();

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const midY = c.y + c.h * 0.5;
      for (let i = 0; i <= c.w - 12; i += 2) {
        const u = i / (c.w - 12);
        const y =
          midY +
          Math.sin(u * Math.PI * 5 - elapsed * 3.4 + c.phase) * 9 +
          Math.cos(u * Math.PI * 11 + elapsed * 4.8) * 3;
        if (i === 0) ctx.moveTo(c.x + 6 + i, y);
        else ctx.lineTo(c.x + 6 + i, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  window.SplitLaneBackground = SplitLaneBackground;
})();
