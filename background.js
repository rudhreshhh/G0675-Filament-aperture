"use strict";

/**
 * Procedural Vacuum Tube Laboratory Background Renderer
 * - Caches static dark metallic architecture, brushed steel grain, rivets,
 *   gantry trusses, conduits, and perspective floor deck to an offscreen canvas.
 * - Renders live glowing tungsten vacuum tubes, volumetric light shafts,
 *   oscilloscope CRT displays, analog gauges, high-voltage cable pulses,
 *   floor reflections, and drifting dust motes at 60 FPS.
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

  function drawRivet(ctx, x, y, radius = 1.8) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.beginPath();
    ctx.arc(x + 0.7, y + 0.8, radius, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.35,
      0.2,
      x,
      y,
      radius
    );
    grad.addColorStop(0, "#4a5869");
    grad.addColorStop(0.65, "#232b36");
    grad.addColorStop(1, "#12171f");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function createBrushedMetalPattern(seed) {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tctx = tile.getContext("2d");
    const rand = mulberry32(seed);

    tctx.clearRect(0, 0, tile.width, tile.height);

    // Subtle horizontal brushed streaks
    for (let i = 0; i < 240; i++) {
      const y = rand() * tile.height;
      const x = rand() * tile.width;
      const len = 18 + rand() * 88;
      const bright = rand() > 0.5;
      tctx.fillStyle = bright
        ? `rgba(180, 200, 224, ${0.01 + rand() * 0.02})`
        : `rgba(0, 0, 0, ${0.03 + rand() * 0.05})`;
      tctx.fillRect(x, y, len, 1);
      if (x + len > tile.width) {
        tctx.fillRect(0, y, x + len - tile.width, 1);
      }
    }

    // Fine metallic pitting / grain
    for (let i = 0; i < 360; i++) {
      const x = rand() * tile.width;
      const y = rand() * tile.height;
      const a = 0.015 + rand() * 0.03;
      tctx.fillStyle = rand() > 0.5 ? `rgba(200,215,235,${a})` : `rgba(0,0,0,${a * 1.4})`;
      tctx.fillRect(x, y, 1.2, 1.2);
    }

    return tile;
  }

  class LabBackground {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.offscreen = document.createElement("canvas");
      this.offCtx = this.offscreen.getContext("2d");
      this.metalTile = createBrushedMetalPattern(4091);
      this.layout = null;
      this.dust = [];
    }

    resize(width, height, dpr) {
      this.width = width;
      this.height = height;
      this.dpr = dpr;

      this.offscreen.width = Math.max(1, Math.floor(width * dpr));
      this.offscreen.height = Math.max(1, Math.floor(height * dpr));
      this.offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.layout = this._buildLayout(width, height);
      this._initParticles();
      this._bakeStaticLayer();
    }

    _buildLayout(w, h) {
      const rand = mulberry32(Math.round(w * 13 + h * 7 + 991));
      const compact = w < 760;
      const cx = w * 0.5;
      const cy = h * 0.45;
      const ceilingY = clamp(h * 0.105, 54, 108);
      const floorY = clamp(h * 0.80, h - 180, h - 80);
      const wallMargin = compact ? clamp(w * 0.05, 16, 40) : clamp(w * 0.08, 42, 128);
      const bayWidth = compact ? clamp(w * 0.22, 92, 155) : clamp(w * 0.21, 165, 310);

      const leftBay = {
        x: wallMargin * 0.55,
        y: ceilingY + 26,
        w: bayWidth,
        h: floorY - ceilingY - 46,
      };
      const rightBay = {
        x: w - wallMargin * 0.55 - bayWidth,
        y: ceilingY + 26,
        w: bayWidth,
        h: floorY - ceilingY - 46,
      };

      const apertureOuterR = clamp(Math.min(w * 0.23, (floorY - ceilingY) * 0.44), 108, 250);
      const apertureInnerR = apertureOuterR * 0.72;

      // Build flanking vacuum tube banks seated directly onto each bay's shelf ledge
      const tubes = [];
      const bankCount = compact ? 2 : 3;
      const addTubeBank = (bay, side) => {
        const innerPad = clamp(bay.w * 0.13, 14, 30);
        const usableW = bay.w - innerPad * 2;
        const slotW = usableW / bankCount;
        const shelfY = bay.y + bay.h * 0.63;
        const minTop = bay.y + 28;
        const maxAvailableH = Math.max(96, shelfY - minTop);

        for (let i = 0; i < bankCount; i++) {
          const isCenterTube = i === 1 || (bankCount === 2 && ((side < 0 && i === 1) || (side > 0 && i === 0)));
          const heightScale = isCenterTube ? 0.94 : i === 0 ? 0.78 : 0.85;
          const tw = clamp(slotW * 0.62, 26, 58);
          const th = Math.min(maxAvailableH * heightScale, 300);
          const tx = bay.x + innerPad + slotW * (i + 0.5);
          const ty = shelfY - th + 2;

          tubes.push({
            x: tx,
            y: ty,
            w: tw,
            h: th,
            side,
            role: "bank",
            phase: rand() * Math.PI * 2,
            flickerSpeed: 1.8 + rand() * 3.4,
            pulseAmp: 0.08 + rand() * 0.08,
            coilTurns: Math.round(clamp(th / 26, 5, 11)),
            baseColor: i === 1 ? "warm" : "amber",
            hasGrid: true,
          });
        }
      };

      addTubeBank(leftBay, -1);
      addTubeBank(rightBay, 1);

      // Build smaller overhead filament indicator tubes on ceiling rail
      const overheadCount = compact ? 4 : 6;
      const railLeft = leftBay.x + leftBay.w + 26;
      const railRight = rightBay.x - 26;
      if (railRight - railLeft > 120) {
        for (let i = 0; i < overheadCount; i++) {
          const frac = (i + 0.5) / overheadCount;
          const tx = lerp(railLeft, railRight, frac);
          const tw = clamp((railRight - railLeft) / (overheadCount * 3.4), 16, 26);
          const th = clamp(ceilingY * 0.56, 30, 48);
          tubes.push({
            x: tx,
            y: ceilingY + 12,
            w: tw,
            h: th,
            side: 0,
            role: "overhead",
            phase: rand() * Math.PI * 2,
            flickerSpeed: 2.2 + rand() * 2.5,
            pulseAmp: 0.06 + rand() * 0.06,
            coilTurns: 4,
            baseColor: i % 2 === 0 ? "amber" : "warm",
            hasGrid: false,
          });
        }
      }

      // Console instrument bays positioned beneath each tube bank
      const makeConsole = (bay, side) => {
        const ch = clamp(bay.h * 0.28, 86, 140);
        return {
          side,
          x: bay.x + 12,
          y: bay.y + bay.h - ch - 12,
          w: bay.w - 24,
          h: ch,
          phase: rand() * Math.PI * 2,
          accent: side < 0 ? "amber" : "cyan",
        };
      };

      const consoles = [makeConsole(leftBay, -1), makeConsole(rightBay, 1)];

      // High-voltage curved cables linking walls, tube bays, and central aperture collar
      const cables = [
        // Left upper catenary to aperture
        {
          p0: { x: leftBay.x + leftBay.w * 0.92, y: ceilingY + 18 },
          p1: { x: leftBay.x + leftBay.w + (cx - (leftBay.x + leftBay.w)) * 0.35, y: ceilingY + 115 },
          p2: { x: cx - apertureOuterR * 1.15, y: cy - apertureOuterR * 0.9 },
          p3: { x: cx - apertureOuterR * 0.88, y: cy - apertureOuterR * 0.48 },
          thickness: 5.5,
          pulseColor: "#ffaa44",
          speed: 0.16,
          phase: 0.1,
        },
        // Right upper catenary to aperture
        {
          p0: { x: rightBay.x + rightBay.w * 0.08, y: ceilingY + 18 },
          p1: { x: rightBay.x - (rightBay.x - cx) * 0.35, y: ceilingY + 125 },
          p2: { x: cx + apertureOuterR * 1.18, y: cy - apertureOuterR * 0.84 },
          p3: { x: cx + apertureOuterR * 0.88, y: cy - apertureOuterR * 0.48 },
          thickness: 5.5,
          pulseColor: "#63e2e8",
          speed: 0.14,
          phase: 0.55,
        },
        // Left lower power feed
        {
          p0: { x: leftBay.x + leftBay.w, y: floorY - 56 },
          p1: { x: leftBay.x + leftBay.w + 48, y: floorY + 8 },
          p2: { x: cx - apertureOuterR * 1.08, y: floorY - 12 },
          p3: { x: cx - apertureOuterR * 0.65, y: cy + apertureOuterR * 0.78 },
          thickness: 6.5,
          pulseColor: "#ff8c24",
          speed: 0.21,
          phase: 0.32,
        },
        // Right lower power feed
        {
          p0: { x: rightBay.x, y: floorY - 56 },
          p1: { x: rightBay.x - 48, y: floorY + 10 },
          p2: { x: cx + apertureOuterR * 1.08, y: floorY - 14 },
          p3: { x: cx + apertureOuterR * 0.65, y: cy + apertureOuterR * 0.78 },
          thickness: 6.5,
          pulseColor: "#ffaa44",
          speed: 0.19,
          phase: 0.78,
        },
      ];

      // Secondary thin signal wires along outer edges
      if (!compact) {
        cables.push(
          {
            p0: { x: 0, y: ceilingY + 52 },
            p1: { x: leftBay.x * 0.7, y: ceilingY + 148 },
            p2: { x: leftBay.x * 0.85, y: floorY - 150 },
            p3: { x: leftBay.x + 14, y: floorY - 40 },
            thickness: 3,
            pulseColor: "#ffbe6b",
            speed: 0.24,
            phase: 0.2,
          },
          {
            p0: { x: w, y: ceilingY + 52 },
            p1: { x: w - leftBay.x * 0.7, y: ceilingY + 150 },
            p2: { x: w - leftBay.x * 0.85, y: floorY - 140 },
            p3: { x: rightBay.x + rightBay.w - 14, y: floorY - 40 },
            thickness: 3,
            pulseColor: "#63e2e8",
            speed: 0.22,
            phase: 0.65,
          }
        );
      }

      // Volumetric light shafts originating near overhead & tube banks
      const shafts = [
        { x: leftBay.x + leftBay.w * 0.52, topW: leftBay.w * 0.55, botW: leftBay.w * 1.3, tilt: 0.16, color: "warm" },
        { x: rightBay.x + rightBay.w * 0.48, topW: rightBay.w * 0.55, botW: rightBay.w * 1.3, tilt: -0.16, color: "warm" },
        { x: cx, topW: apertureOuterR * 0.75, botW: apertureOuterR * 1.65, tilt: 0, color: "cool" },
      ];

      return {
        cx,
        cy,
        ceilingY,
        floorY,
        wallMargin,
        leftBay,
        rightBay,
        apertureOuterR,
        apertureInnerR,
        tubes,
        consoles,
        cables,
        shafts,
        compact,
      };
    }

    _initParticles() {
      const { width, height } = this;
      const rand = mulberry32(7331);
      const count = clamp(Math.floor((width * height) / 22000), 34, 92);

      this.dust = [];
      for (let i = 0; i < count; i++) {
        this.dust.push({
          x: rand() * width,
          y: rand() * height,
          r: 0.8 + rand() * 1.9,
          vx: (rand() - 0.5) * 8,
          vy: -6 - rand() * 16,
          alpha: 0.12 + rand() * 0.34,
          phase: rand() * Math.PI * 2,
          warm: rand() > 0.26,
        });
      }
    }

    _bakeStaticLayer() {
      const ctx = this.offCtx;
      const { width: w, height: h } = this;
      const L = this.layout;
      const rand = mulberry32(2026);

      ctx.save();

      // 1. Deep dark metallic chamber base gradient
      const bgGrad = ctx.createRadialGradient(
        L.cx,
        L.cy,
        L.apertureInnerR * 0.4,
        L.cx,
        L.cy,
        Math.max(w, h) * 0.78
      );
      bgGrad.addColorStop(0, "#151b24");
      bgGrad.addColorStop(0.45, "#0d1118");
      bgGrad.addColorStop(0.85, "#07090e");
      bgGrad.addColorStop(1, "#040609");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Apply tiled brushed steel texture subtly across walls
      const metalPattern = ctx.createPattern(this.metalTile, "repeat");
      if (metalPattern) {
        ctx.fillStyle = metalPattern;
        ctx.fillRect(0, 0, w, L.floorY);
      }

      // 3. Structural rear wall metallic grid panels with beveled seams & rivets
      const cols = L.compact ? 6 : 10;
      const rows = 5;
      const panelW = w / cols;
      const panelH = (L.floorY - L.ceilingY) / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = c * panelW;
          const py = L.ceilingY + r * panelH;
          const inset = 3;
          const toneShift = (rand() - 0.5) * 6;
          const base = Math.round(18 + toneShift);
          const pGrad = ctx.createLinearGradient(px, py, px + panelW, py + panelH);
          pGrad.addColorStop(0, `rgba(${base + 12}, ${base + 17}, ${base + 25}, 0.58)`);
          pGrad.addColorStop(0.55, `rgba(${base + 3}, ${base + 7}, ${base + 13}, 0.34)`);
          pGrad.addColorStop(1, `rgba(${Math.max(6, base - 7)}, ${Math.max(8, base - 5)}, ${Math.max(11, base - 2)}, 0.65)`);

          ctx.fillStyle = pGrad;
          ctx.fillRect(px + inset, py + inset, panelW - inset * 2, panelH - inset * 2);

          // Recessed seam shadow
          ctx.strokeStyle = "rgba(0, 0, 0, 0.72)";
          ctx.lineWidth = 2;
          ctx.strokeRect(px + inset, py + inset, panelW - inset * 2, panelH - inset * 2);

          // Top-left cool metallic bevel highlight
          ctx.strokeStyle = "rgba(130, 165, 200, 0.085)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + inset + 1, py + panelH - inset - 1);
          ctx.lineTo(px + inset + 1, py + inset + 1);
          ctx.lineTo(px + panelW - inset - 1, py + inset + 1);
          ctx.stroke();

          // Corner rivets on visible outer panels
          const distCenter = Math.hypot(px + panelW * 0.5 - L.cx, py + panelH * 0.5 - L.cy);
          if (distCenter > L.apertureOuterR * 0.92) {
            const rv = 9;
            drawRivet(ctx, px + rv, py + rv, 1.5);
            drawRivet(ctx, px + panelW - rv, py + rv, 1.5);
            drawRivet(ctx, px + rv, py + panelH - rv, 1.5);
            drawRivet(ctx, px + panelW - rv, py + panelH - rv, 1.5);
          }
        }
      }

      // 4. Vertical heavy bulkhead ribs flanking center chamber
      const ribPositions = [
        L.leftBay.x + L.leftBay.w + 10,
        L.rightBay.x - 10,
        L.leftBay.x - 12,
        L.rightBay.x + L.rightBay.w + 12,
      ];
      for (const rx of ribPositions) {
        if (rx < -20 || rx > w + 20) continue;
        const ribGrad = ctx.createLinearGradient(rx - 10, 0, rx + 10, 0);
        ribGrad.addColorStop(0, "#090c11");
        ribGrad.addColorStop(0.28, "#252e3a");
        ribGrad.addColorStop(0.5, "#151b23");
        ribGrad.addColorStop(0.76, "#2c3644");
        ribGrad.addColorStop(1, "#07090d");
        ctx.fillStyle = ribGrad;
        ctx.fillRect(rx - 9, L.ceilingY, 18, L.floorY - L.ceilingY);

        for (let y = L.ceilingY + 26; y < L.floorY - 18; y += 54) {
          drawRivet(ctx, rx, y, 2.0);
        }
      }

      // 5. Recessed angled corner steel gussets & side wall depth plates
      this._drawPerspectiveWallPanels(ctx, w, h, L);

      // 6. Central recessed aperture bulkhead housing (static machined frame)
      this._drawApertureHousing(ctx, L);

      // 7. Recessed left & right vacuum tube mounting bays
      this._drawTubeBayChassis(ctx, L.leftBay, -1);
      this._drawTubeBayChassis(ctx, L.rightBay, 1);

      // 8. Heavy horizontal overhead piping & industrial steel gantry truss
      this._drawCeilingGantry(ctx, w, L);

      // 9. Perspective grated metallic floor deck
      this._drawPerspectiveFloor(ctx, w, h, L);

      // 10. Console metallic bezels (static housings)
      for (const consoleDef of L.consoles) {
        this._drawConsoleChassis(ctx, consoleDef);
      }

      ctx.restore();
    }

    _drawPerspectiveWallPanels(ctx, w, h, L) {
      // Subtle dark diagonal corner wings to frame the laboratory like a chamber
      const drawWing = (side) => {
        const outerX = side < 0 ? 0 : w;
        const innerX = side < 0 ? L.leftBay.x - 16 : L.rightBay.x + L.rightBay.w + 16;
        if (Math.abs(innerX - outerX) < 10) return;

        const wingGrad = ctx.createLinearGradient(outerX, 0, innerX, 0);
        wingGrad.addColorStop(0, "rgba(4, 6, 9, 0.95)");
        wingGrad.addColorStop(1, "rgba(18, 24, 32, 0.35)");
        ctx.fillStyle = wingGrad;
        ctx.fillRect(Math.min(outerX, innerX), L.ceilingY, Math.abs(innerX - outerX), L.floorY - L.ceilingY);

        // Diagonal louver vents tucked in outer side walls
        ctx.strokeStyle = "rgba(8, 10, 14, 0.85)";
        ctx.lineWidth = 3;
        const ventTop = L.ceilingY + 60;
        const ventBot = L.floorY - 90;
        for (let y = ventTop; y < ventBot; y += 22) {
          ctx.beginPath();
          ctx.moveTo(outerX, y + (side < 0 ? -12 : 12));
          ctx.lineTo(innerX, y);
          ctx.stroke();

          ctx.strokeStyle = "rgba(140, 165, 190, 0.06)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(outerX, y + (side < 0 ? -10 : 14));
          ctx.lineTo(innerX, y + 2);
          ctx.stroke();

          ctx.strokeStyle = "rgba(8, 10, 14, 0.85)";
          ctx.lineWidth = 3;
        }
      };

      drawWing(-1);
      drawWing(1);
    }

    _drawApertureHousing(ctx, L) {
      const { cx, cy, apertureOuterR: outerR, apertureInnerR: innerR } = L;

      // Dark octagonal recessed backing plate
      ctx.save();
      ctx.translate(cx, cy);

      const plateR = outerR * 1.18;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        const px = Math.cos(a) * plateR;
        const py = Math.sin(a) * plateR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const plateGrad = ctx.createRadialGradient(-plateR * 0.25, -plateR * 0.25, innerR * 0.5, 0, 0, plateR);
      plateGrad.addColorStop(0, "#1c232e");
      plateGrad.addColorStop(0.65, "#11161e");
      plateGrad.addColorStop(1, "#080b10");
      ctx.fillStyle = plateGrad;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.stroke();

      // Subtle inner bevel around octagon
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(155, 185, 220, 0.11)";
      ctx.stroke();

      // Structural mounting struts radiating from outer ring
      ctx.strokeStyle = "rgba(38, 48, 62, 0.8)";
      ctx.lineWidth = 10;
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (outerR - 6), Math.sin(a) * (outerR - 6));
        ctx.lineTo(Math.cos(a) * (plateR - 6), Math.sin(a) * (plateR - 6));
        ctx.stroke();
      }

      // Machined outer titanium housing ring
      const ringGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      ringGrad.addColorStop(0, "#354152");
      ringGrad.addColorStop(0.28, "#1b222c");
      ringGrad.addColorStop(0.55, "#2b3544");
      ringGrad.addColorStop(0.82, "#12171f");
      ringGrad.addColorStop(1, "#303b4a");

      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.stroke();

      // Dark inner aperture recessed well (keeps center calm & high contrast for gameplay)
      const wellGrad = ctx.createRadialGradient(0, -innerR * 0.12, innerR * 0.08, 0, 0, innerR);
      wellGrad.addColorStop(0, "#0b0f15");
      wellGrad.addColorStop(0.68, "#06080c");
      wellGrad.addColorStop(1, "#020305");
      ctx.fillStyle = wellGrad;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();

      // Recessed aperture shutter blades inside edge of well (subtle mechanical detail)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = "rgba(65, 82, 104, 0.18)";
      ctx.lineWidth = 1.2;
      const blades = 12;
      for (let i = 0; i < blades; i++) {
        const a = (Math.PI * 2 * i) / blades;
        const x1 = Math.cos(a) * innerR * 1.02;
        const y1 = Math.sin(a) * innerR * 1.02;
        const x2 = Math.cos(a + 0.52) * innerR * 0.62;
        const y2 = Math.sin(a + 0.52) * innerR * 0.62;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();

      // Machined degree tick ring & recessed brass/steel rivets around bezel
      const boltR = (outerR + innerR) * 0.5;
      for (let i = 0; i < 60; i++) {
        const a = (Math.PI * 2 * i) / 60;
        const isMajor = i % 5 === 0;
        const r1 = innerR + 6;
        const r2 = innerR + (isMajor ? 15 : 10);
        ctx.strokeStyle = isMajor ? "rgba(255, 194, 112, 0.28)" : "rgba(165, 190, 215, 0.14)";
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }

      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        drawRivet(ctx, Math.cos(a) * (boltR + 10), Math.sin(a) * (boltR + 10), 2.5);
      }

      // Faint inner machined groove
      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, innerR + 1, 0, Math.PI * 2);
      ctx.stroke();

      // Thin copper accent ring inlaid near outer bevel
      ctx.strokeStyle = "rgba(205, 128, 56, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    _drawTubeBayChassis(ctx, bay) {
      // Heavy recessed steel bay housing
      ctx.save();
      drawRoundedRect(ctx, bay.x, bay.y, bay.w, bay.h, 8);
      const alcoveGrad = ctx.createLinearGradient(bay.x, bay.y, bay.x + bay.w, bay.y + bay.h);
      alcoveGrad.addColorStop(0, "#090c11");
      alcoveGrad.addColorStop(0.5, "#05070a");
      alcoveGrad.addColorStop(1, "#0b0f15");
      ctx.fillStyle = alcoveGrad;
      ctx.fill();

      // Inner shadow inset around bay
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
      ctx.stroke();

      // Metallic outer frame bevel
      drawRoundedRect(ctx, bay.x - 4, bay.y - 4, bay.w + 8, bay.h + 8, 10);
      ctx.lineWidth = 3;
      const frameGrad = ctx.createLinearGradient(bay.x, bay.y, bay.x, bay.y + bay.h);
      frameGrad.addColorStop(0, "#3a4656");
      frameGrad.addColorStop(0.5, "#1b232e");
      frameGrad.addColorStop(1, "#2a3340");
      ctx.strokeStyle = frameGrad;
      ctx.stroke();

      // Subtle vertical heat-sink louver lines inside recessed bay
      ctx.strokeStyle = "rgba(42, 54, 70, 0.25)";
      ctx.lineWidth = 1;
      for (let x = bay.x + 14; x < bay.x + bay.w - 10; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, bay.y + 8);
        ctx.lineTo(x, bay.y + bay.h * 0.72);
        ctx.stroke();
      }

      // Corner mounting bolts
      drawRivet(ctx, bay.x + 9, bay.y + 9, 2.2);
      drawRivet(ctx, bay.x + bay.w - 9, bay.y + 9, 2.2);
      drawRivet(ctx, bay.x + 9, bay.y + bay.h - 9, 2.2);
      drawRivet(ctx, bay.x + bay.w - 9, bay.y + bay.h - 9, 2.2);

      // Subtle brass/amber warning plate strip along top sill
      const stripY = bay.y + 18;
      ctx.fillStyle = "rgba(180, 120, 48, 0.14)";
      ctx.fillRect(bay.x + 20, stripY, bay.w - 40, 3);

      // Metallic shelf ledge underneath vacuum tubes
      const shelfY = bay.y + bay.h * 0.63;
      const shelfGrad = ctx.createLinearGradient(bay.x, shelfY, bay.x, shelfY + 14);
      shelfGrad.addColorStop(0, "#3a4452");
      shelfGrad.addColorStop(0.45, "#1d242e");
      shelfGrad.addColorStop(1, "#0b0e13");
      ctx.fillStyle = shelfGrad;
      ctx.fillRect(bay.x + 4, shelfY, bay.w - 8, 12);

      ctx.strokeStyle = "rgba(255, 178, 82, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bay.x + 8, shelfY + 1);
      ctx.lineTo(bay.x + bay.w - 8, shelfY + 1);
      ctx.stroke();

      ctx.restore();
    }

    _drawCeilingGantry(ctx, w, L) {
      const cy = L.ceilingY;

      // Dark ceiling recess
      const ceilGrad = ctx.createLinearGradient(0, 0, 0, cy);
      ceilGrad.addColorStop(0, "#030407");
      ceilGrad.addColorStop(0.7, "#0b0f16");
      ceilGrad.addColorStop(1, "#18202a");
      ctx.fillStyle = ceilGrad;
      ctx.fillRect(0, 0, w, cy);

      // Horizontal heavy conduit pipes
      const pipes = [
        { y: cy * 0.30, h: 12, colorA: "#3c4756", colorB: "#10151c" },
        { y: cy * 0.56, h: 8, colorA: "#7b532d", colorB: "#20150c" }, // copper/brass bus pipe
      ];
      for (const p of pipes) {
        const pg = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        pg.addColorStop(0, p.colorB);
        pg.addColorStop(0.32, p.colorA);
        pg.addColorStop(0.72, p.colorB);
        pg.addColorStop(1, "#05070a");
        ctx.fillStyle = pg;
        ctx.fillRect(0, p.y, w, p.h);

        // Pipe flange couplings
        for (let x = 90; x < w; x += 180) {
          ctx.fillStyle = "#262f3c";
          ctx.fillRect(x - 4, p.y - 3, 8, p.h + 6);
          ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
          ctx.fillRect(x + 4, p.y - 3, 2, p.h + 6);
        }
      }

      // Steel truss diagonal cross-bracing across upper gantry
      ctx.save();
      ctx.strokeStyle = "rgba(38, 48, 62, 0.65)";
      ctx.lineWidth = 4;
      const step = 72;
      ctx.beginPath();
      for (let x = -step; x < w + step; x += step) {
        ctx.moveTo(x, cy - 2);
        ctx.lineTo(x + step * 0.5, 4);
        ctx.lineTo(x + step, cy - 2);
      }
      ctx.stroke();
      ctx.restore();

      // Heavy bottom ceiling girder lip
      const beamGrad = ctx.createLinearGradient(0, cy - 10, 0, cy + 8);
      beamGrad.addColorStop(0, "#10161e");
      beamGrad.addColorStop(0.35, "#344152");
      beamGrad.addColorStop(0.7, "#161d26");
      beamGrad.addColorStop(1, "#05070b");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, cy - 8, w, 14);

      for (let x = 32; x < w; x += 64) {
        drawRivet(ctx, x, cy - 1, 1.8);
      }
    }

    _drawPerspectiveFloor(ctx, w, h, L) {
      const fy = L.floorY;
      const floorH = h - fy;

      // Base metallic floor gradient
      const floorGrad = ctx.createLinearGradient(0, fy, 0, h);
      floorGrad.addColorStop(0, "#121821");
      floorGrad.addColorStop(0.18, "#0e131b");
      floorGrad.addColorStop(0.7, "#090c12");
      floorGrad.addColorStop(1, "#040609");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, fy, w, floorH);

      // Perspective metallic deck seams converging toward center horizon
      const vanishX = L.cx;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, fy, w, floorH);
      ctx.clip();

      ctx.strokeStyle = "rgba(120, 155, 195, 0.085)";
      ctx.lineWidth = 1.2;
      const rayCount = 18;
      for (let i = -rayCount; i <= rayCount; i++) {
        const bottomX = L.cx + i * (w / 11);
        ctx.beginPath();
        ctx.moveTo(vanishX + (bottomX - vanishX) * 0.2, fy);
        ctx.lineTo(bottomX, h);
        ctx.stroke();
      }

      // Exponentially spaced horizontal grating cross-bars for depth
      const rows = 9;
      for (let i = 1; i <= rows; i++) {
        const t = i / rows;
        const y = fy + Math.pow(t, 1.75) * floorH;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(155, 185, 215, 0.12)" : "rgba(0, 0, 0, 0.55)";
        ctx.lineWidth = i % 3 === 0 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Recessed glowing cable trench strip down center floor leading to aperture
      const trenchTopW = L.apertureInnerR * 0.55;
      const trenchBotW = L.apertureInnerR * 1.15;
      ctx.beginPath();
      ctx.moveTo(L.cx - trenchTopW * 0.5, fy);
      ctx.lineTo(L.cx + trenchTopW * 0.5, fy);
      ctx.lineTo(L.cx + trenchBotW * 0.5, h);
      ctx.lineTo(L.cx - trenchBotW * 0.5, h);
      ctx.closePath();
      ctx.fillStyle = "rgba(4, 6, 9, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 168, 72, 0.14)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Perforated steel grating ticks inside trench
      ctx.strokeStyle = "rgba(110, 130, 155, 0.12)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 12; i++) {
        const t = Math.pow(i / 12, 1.55);
        const y = fy + t * floorH;
        const halfW = lerp(trenchTopW, trenchBotW, t) * 0.45;
        ctx.beginPath();
        ctx.moveTo(L.cx - halfW, y);
        ctx.lineTo(L.cx + halfW, y);
        ctx.stroke();
      }

      ctx.restore();

      // Floor bulkhead threshold sill with muted industrial hazard chevrons
      const sillH = 10;
      const sillGrad = ctx.createLinearGradient(0, fy - sillH * 0.5, 0, fy + sillH * 0.5);
      sillGrad.addColorStop(0, "#3a4554");
      sillGrad.addColorStop(0.5, "#19202a");
      sillGrad.addColorStop(1, "#07090d");
      ctx.fillStyle = sillGrad;
      ctx.fillRect(0, fy - 4, w, sillH);

      // Muted caution dashes near side bays only
      const drawCautionStrip = (x, width) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, fy - 2, width, 6);
        ctx.clip();
        ctx.fillStyle = "rgba(205, 138, 46, 0.28)";
        for (let sx = x - 12; sx < x + width + 12; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(sx, fy + 4);
          ctx.lineTo(sx + 6, fy - 2);
          ctx.lineTo(sx + 13, fy - 2);
          ctx.lineTo(sx + 7, fy + 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      };
      drawCautionStrip(L.leftBay.x, L.leftBay.w);
      drawCautionStrip(L.rightBay.x, L.rightBay.w);
    }

    _drawConsoleChassis(ctx, c) {
      ctx.save();
      drawRoundedRect(ctx, c.x, c.y, c.w, c.h, 6);
      const bodyGrad = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
      bodyGrad.addColorStop(0, "#1d2530");
      bodyGrad.addColorStop(1, "#0d1117");
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#323f50";
      ctx.stroke();

      // Recessed screen cavity on left/top area of console
      const screenW = Math.max(46, c.w * 0.56);
      const screenH = Math.max(38, c.h - 24);
      const sx = c.x + 10;
      const sy = c.y + 12;
      drawRoundedRect(ctx, sx, sy, screenW, screenH, 4);
      ctx.fillStyle = c.accent === "amber" ? "#0e0904" : "#040d10";
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    }

    update(dt) {
      const { width: w, height: h } = this;
      if (!w || !h) return;

      for (const p of this.dust) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -12) {
          p.y = h + 10;
          p.x = ((p.x % w) + w) % w;
        }
        if (p.x < -12) p.x = w + 10;
        if (p.x > w + 12) p.x = -10;
      }
    }

    render(ctx, elapsed, pointerParallax) {
      const { width: w, height: h, layout: L } = this;
      if (!L) return;

      const px = pointerParallax ? pointerParallax.x : 0;
      const py = pointerParallax ? pointerParallax.y : 0;

      // 1. Static pre-baked metallic laboratory room
      ctx.drawImage(this.offscreen, 0, 0, w, h);

      // 2. Dynamic atmospheric glow & tungsten backlight behind central aperture
      this._renderApertureGlow(ctx, L, elapsed);

      // 3. Floor warm reflection pools synchronized to tube glow
      const tubeLevels = L.tubes.map((t) => {
        const wave = Math.sin(elapsed * t.flickerSpeed + t.phase) * 0.65
          + Math.sin(elapsed * t.flickerSpeed * 2.7 + t.phase * 1.9) * 0.35;
        return clamp(0.86 + wave * t.pulseAmp, 0.65, 1.08);
      });

      this._renderFloorReflections(ctx, L, tubeLevels, px);

      // 4. Volumetric light shafts drifting softly across chamber
      this._renderLightShafts(ctx, L, elapsed, px * 0.4);

      // 5. High-voltage cables & animated energy pulses
      this._renderCables(ctx, L, elapsed, px * 0.25, py * 0.2);

      // 6. Vacuum tubes (glowing tungsten coils, metal grids, glass highlights)
      for (let i = 0; i < L.tubes.length; i++) {
        const t = L.tubes[i];
        const ox = t.role === "bank" ? px * 0.06 : px * 0.08;
        const oy = t.role === "bank" ? 0 : py * 0.08;
        this._renderVacuumTube(ctx, t, tubeLevels[i], elapsed, ox, oy);
      }

      // 7. Live futuristic diagnostic consoles (oscilloscopes, analog gauges, LEDs)
      for (const c of L.consoles) {
        this._renderConsoleDisplays(ctx, c, elapsed);
      }

      // 8. Floating illuminated dust motes / ionized particles
      this._renderDust(ctx, elapsed, px * 0.75, py * 0.5);

      // 9. Final cinematic chamber vignette
      this._renderVignette(ctx, w, h, L);
    }

    _renderApertureGlow(ctx, L, elapsed) {
      const { cx, cy, apertureOuterR: outerR, apertureInnerR: innerR } = L;
      const breathe = 0.85 + Math.sin(elapsed * 1.15) * 0.15;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Warm tungsten halo leaking around outer aperture housing
      const backGlow = ctx.createRadialGradient(cx, cy, innerR * 0.9, cx, cy, outerR * 1.72);
      backGlow.addColorStop(0, `rgba(255, 130, 32, ${0.06 * breathe})`);
      backGlow.addColorStop(0.45, `rgba(255, 110, 20, ${0.095 * breathe})`);
      backGlow.addColorStop(0.75, `rgba(255, 92, 16, ${0.03 * breathe})`);
      backGlow.addColorStop(1, "rgba(255, 92, 16, 0)");
      ctx.fillStyle = backGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR * 1.72, 0, Math.PI * 2);
      ctx.fill();

      // Subtle cool cyan futuristic calibration arcs rotating inside rim
      ctx.translate(cx, cy);
      ctx.lineWidth = 1.6;

      ctx.rotate(elapsed * 0.08);
      ctx.strokeStyle = `rgba(98, 224, 232, ${0.22 * breathe})`;
      for (let i = 0; i < 3; i++) {
        const start = i * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, innerR + 3, start, start + 0.55);
        ctx.stroke();
      }

      ctx.rotate(-elapsed * 0.14);
      ctx.strokeStyle = `rgba(255, 178, 72, ${0.26 * breathe})`;
      for (let i = 0; i < 2; i++) {
        const start = i * Math.PI + 0.4;
        ctx.beginPath();
        ctx.arc(0, 0, outerR - 11, start, start + 0.42);
        ctx.stroke();
      }

      ctx.restore();
    }

    _renderFloorReflections(ctx, L, tubeLevels, px) {
      const fy = L.floorY;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < L.tubes.length; i++) {
        const t = L.tubes[i];
        if (t.role !== "bank") continue;
        const level = tubeLevels[i];
        const rx = t.x + px * 0.18;
        const ry = fy + 26 + (i % 3) * 14;
        const radiusX = t.w * 2.2;
        const radiusY = 38;

        ctx.save();
        ctx.translate(rx, ry);
        ctx.scale(1, radiusY / radiusX);
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, radiusX);
        grad.addColorStop(0, `rgba(255, 152, 48, ${0.14 * level})`);
        grad.addColorStop(0.55, `rgba(255, 108, 24, ${0.055 * level})`);
        grad.addColorStop(1, "rgba(255, 90, 10, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, radiusX, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Subtle warm glow traveling down central floor cable trench
      const tGrad = ctx.createLinearGradient(L.cx, fy, L.cx, this.height);
      tGrad.addColorStop(0, "rgba(255, 155, 58, 0.11)");
      tGrad.addColorStop(0.5, "rgba(255, 118, 24, 0.045)");
      tGrad.addColorStop(1, "rgba(255, 100, 16, 0)");
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(L.cx - L.apertureInnerR * 0.25, fy);
      ctx.lineTo(L.cx + L.apertureInnerR * 0.25, fy);
      ctx.lineTo(L.cx + L.apertureInnerR * 0.56, this.height);
      ctx.lineTo(L.cx - L.apertureInnerR * 0.56, this.height);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _renderLightShafts(ctx, L, elapsed, ox) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < L.shafts.length; i++) {
        const s = L.shafts[i];
        const sway = Math.sin(elapsed * 0.35 + i * 2.1) * 14;
        const topX = s.x + ox;
        const botX = s.x + ox + s.tilt * this.height * 0.45 + sway;
        const topY = L.ceilingY;
        const botY = L.floorY + 30;

        const grad = ctx.createLinearGradient(topX, topY, botX, botY);
        if (s.color === "warm") {
          grad.addColorStop(0, "rgba(255, 166, 72, 0.062)");
          grad.addColorStop(0.55, "rgba(255, 128, 36, 0.025)");
          grad.addColorStop(1, "rgba(255, 110, 20, 0)");
        } else {
          grad.addColorStop(0, "rgba(110, 210, 230, 0.045)");
          grad.addColorStop(0.55, "rgba(85, 180, 210, 0.014)");
          grad.addColorStop(1, "rgba(85, 180, 210, 0)");
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(topX - s.topW * 0.5, topY);
        ctx.lineTo(topX + s.topW * 0.5, topY);
        ctx.lineTo(botX + s.botW * 0.5, botY);
        ctx.lineTo(botX - s.botW * 0.5, botY);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    _renderCables(ctx, L, elapsed, ox, oy) {
      ctx.save();
      ctx.translate(ox, oy);

      for (const cable of L.cables) {
        // Outer dark drop shadow
        ctx.strokeStyle = "rgba(0, 0, 0, 0.65)";
        ctx.lineWidth = cable.thickness + 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cable.p0.x, cable.p0.y + 4);
        ctx.bezierCurveTo(
          cable.p1.x, cable.p1.y + 4,
          cable.p2.x, cable.p2.y + 4,
          cable.p3.x, cable.p3.y + 4
        );
        ctx.stroke();

        // Dark rubber/braided sheath
        ctx.strokeStyle = "#161d26";
        ctx.lineWidth = cable.thickness;
        ctx.beginPath();
        ctx.moveTo(cable.p0.x, cable.p0.y);
        ctx.bezierCurveTo(cable.p1.x, cable.p1.y, cable.p2.x, cable.p2.y, cable.p3.x, cable.p3.y);
        ctx.stroke();

        // Specular ridge along top of cable
        ctx.strokeStyle = "rgba(130, 160, 195, 0.22)";
        ctx.lineWidth = Math.max(1, cable.thickness * 0.24);
        ctx.beginPath();
        ctx.moveTo(cable.p0.x, cable.p0.y - 1);
        ctx.bezierCurveTo(
          cable.p1.x, cable.p1.y - 1,
          cable.p2.x, cable.p2.y - 1,
          cable.p3.x, cable.p3.y - 1
        );
        ctx.stroke();

        // Animated energy pulse gliding along cable
        const t = (elapsed * cable.speed + cable.phase) % 1;
        const pos = cubicPoint(cable.p0, cable.p1, cable.p2, cable.p3, t);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const glowR = cable.thickness * 3.4;
        const pGrad = ctx.createRadialGradient(pos.x, pos.y, 0.5, pos.x, pos.y, glowR);
        pGrad.addColorStop(0, "#fff5db");
        pGrad.addColorStop(0.28, cable.pulseColor);
        pGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    _renderVacuumTube(ctx, tube, level, elapsed, ox, oy) {
      const x = tube.x + ox;
      const y = tube.y + oy;
      const w = tube.w;
      const h = tube.h;
      const left = x - w * 0.5;
      const capR = w * 0.5;
      const bodyTop = y + capR;
      const socketH = tube.role === "bank" ? clamp(h * 0.16, 22, 34) : 10;
      const bodyBot = y + h - socketH;

      ctx.save();

      // 1. Ambient tungsten aura emitted onto surrounding metallic bay
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const auraR = Math.max(w * 2.8, h * 0.72);
      const aura = ctx.createRadialGradient(x, (bodyTop + bodyBot) * 0.5, w * 0.12, x, (bodyTop + bodyBot) * 0.5, auraR);
      if (tube.baseColor === "warm") {
        aura.addColorStop(0, `rgba(255, 198, 92, ${0.32 * level})`);
        aura.addColorStop(0.28, `rgba(255, 128, 28, ${0.20 * level})`);
        aura.addColorStop(0.62, `rgba(255, 84, 14, ${0.075 * level})`);
        aura.addColorStop(1, "rgba(255, 84, 14, 0)");
      } else {
        aura.addColorStop(0, `rgba(255, 170, 64, ${0.28 * level})`);
        aura.addColorStop(0.32, `rgba(255, 108, 20, ${0.18 * level})`);
        aura.addColorStop(0.65, `rgba(210, 68, 10, ${0.065 * level})`);
        aura.addColorStop(1, "rgba(210, 68, 10, 0)");
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(x, (bodyTop + bodyBot) * 0.5, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Glass envelope silhouette path (domed top, straight cylinder sides)
      const traceEnvelope = () => {
        ctx.beginPath();
        ctx.moveTo(left, bodyBot);
        ctx.lineTo(left, bodyTop);
        ctx.arc(x, bodyTop, capR, Math.PI, 0, false);
        ctx.lineTo(left + w, bodyBot);
        ctx.closePath();
      };

      // Dark tinted borosilicate interior cavity
      traceEnvelope();
      const glassGrad = ctx.createLinearGradient(left, y, left + w, y);
      glassGrad.addColorStop(0, "rgba(18, 24, 30, 0.88)");
      glassGrad.addColorStop(0.22, "rgba(38, 22, 12, 0.72)");
      glassGrad.addColorStop(0.5, `rgba(68, 34, 12, ${0.58 * level})`);
      glassGrad.addColorStop(0.78, "rgba(32, 20, 14, 0.74)");
      glassGrad.addColorStop(1, "rgba(12, 18, 24, 0.90)");
      ctx.fillStyle = glassGrad;
      ctx.fill();

      // Clip interior electrode assembly & glowing tungsten coil inside glass
      ctx.save();
      traceEnvelope();
      ctx.clip();

      // Silver getter flash coating near upper glass dome
      const getterGrad = ctx.createLinearGradient(x, y, x, bodyTop + capR * 0.35);
      getterGrad.addColorStop(0, "rgba(165, 185, 205, 0.38)");
      getterGrad.addColorStop(0.55, "rgba(110, 130, 150, 0.14)");
      getterGrad.addColorStop(1, "rgba(110, 130, 150, 0)");
      ctx.fillStyle = getterGrad;
      ctx.fillRect(left, y, w, capR * 1.4);

      // Internal mica spacer discs & vertical anode support rods
      const innerTop = bodyTop + capR * 0.18;
      const innerBot = bodyBot - 8;
      const innerH = innerBot - innerTop;
      const rodOff = w * 0.24;

      if (tube.hasGrid && innerH > 30) {
        // Dark gunmetal anode plate side panels
        ctx.fillStyle = "rgba(18, 22, 28, 0.65)";
        ctx.fillRect(x - w * 0.31, innerTop + innerH * 0.1, w * 0.11, innerH * 0.78);
        ctx.fillRect(x + w * 0.20, innerTop + innerH * 0.1, w * 0.11, innerH * 0.78);

        // Horizontal mica separator wafers
        ctx.fillStyle = "rgba(130, 136, 148, 0.28)";
        ctx.fillRect(x - w * 0.34, innerTop + innerH * 0.1, w * 0.68, 3);
        ctx.fillRect(x - w * 0.34, innerBot - innerH * 0.12, w * 0.68, 3);

        // Fine grid wires
        ctx.strokeStyle = "rgba(255, 198, 128, 0.14)";
        ctx.lineWidth = 0.8;
        for (let gy = innerTop + innerH * 0.16; gy < innerBot - innerH * 0.16; gy += 9) {
          ctx.beginPath();
          ctx.moveTo(x - rodOff, gy);
          ctx.lineTo(x + rodOff, gy);
          ctx.stroke();
        }
      }

      // Support rods
      ctx.strokeStyle = "rgba(95, 108, 122, 0.58)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - rodOff, innerTop);
      ctx.lineTo(x - rodOff, bodyBot);
      ctx.moveTo(x + rodOff, innerTop);
      ctx.lineTo(x + rodOff, bodyBot);
      ctx.stroke();

      // Glowing tungsten filament coil (3 additive passes)
      const coilTop = innerTop + innerH * 0.16;
      const coilBot = innerBot - innerH * 0.16;
      const coilH = Math.max(12, coilBot - coilTop);
      const coilHalfW = w * 0.16;
      const turns = tube.coilTurns;

      const traceFilament = () => {
        ctx.beginPath();
        ctx.moveTo(x - coilHalfW * 0.5, bodyBot);
        ctx.lineTo(x - coilHalfW * 0.5, coilBot);
        for (let i = 0; i <= turns; i++) {
          const ty = coilBot - (i / turns) * coilH;
          const dir = i % 2 === 0 ? -1 : 1;
          ctx.lineTo(x + dir * coilHalfW, ty);
        }
        ctx.lineTo(x + coilHalfW * 0.5, coilTop - 3);
        ctx.lineTo(x + coilHalfW * 0.5, bodyBot);
      };

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Wide orange bloom pass
      ctx.strokeStyle = `rgba(255, 100, 12, ${0.42 * level})`;
      ctx.lineWidth = Math.max(6, w * 0.24);
      traceFilament();
      ctx.stroke();

      // Bright golden-amber pass
      ctx.strokeStyle = `rgba(255, 188, 72, ${0.78 * level})`;
      ctx.lineWidth = Math.max(2.6, w * 0.09);
      traceFilament();
      ctx.stroke();

      // Incandescent white-hot core filament
      ctx.strokeStyle = `rgba(255, 248, 214, ${0.95 * level})`;
      ctx.lineWidth = Math.max(1.1, w * 0.032);
      traceFilament();
      ctx.stroke();

      // Bottom cathode heater glow shimmer
      const heaterR = w * 0.36;
      const hGrad = ctx.createRadialGradient(x, bodyBot - 4, 1, x, bodyBot - 4, heaterR);
      hGrad.addColorStop(0, `rgba(255, 214, 130, ${0.48 * level})`);
      hGrad.addColorStop(0.5, `rgba(255, 110, 18, ${0.18 * level})`);
      hGrad.addColorStop(1, "rgba(255, 110, 18, 0)");
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(x, bodyBot - 4, heaterR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Subtle rising plasma shimmer inside tall tubes
      if (tube.role === "bank") {
        const shimmerY = bodyBot - ((elapsed * 18 + tube.phase * 40) % Math.max(20, coilH));
        const sGrad = ctx.createRadialGradient(x, shimmerY, 1, x, shimmerY, w * 0.4);
        sGrad.addColorStop(0, `rgba(255, 224, 150, ${0.09 * level})`);
        sGrad.addColorStop(1, "rgba(255, 160, 60, 0)");
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(x, shimmerY, w * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Vertical crisp glass specular highlights
      const specGrad = ctx.createLinearGradient(left, y, left + w * 0.32, y);
      specGrad.addColorStop(0, "rgba(205, 232, 255, 0.24)");
      specGrad.addColorStop(0.45, "rgba(205, 232, 255, 0.05)");
      specGrad.addColorStop(1, "rgba(205, 232, 255, 0)");
      ctx.fillStyle = specGrad;
      ctx.fillRect(left + w * 0.1, bodyTop, w * 0.12, bodyBot - bodyTop);

      ctx.fillStyle = "rgba(255, 230, 195, 0.12)";
      ctx.fillRect(left + w * 0.78, bodyTop + 6, Math.max(1.5, w * 0.05), bodyBot - bodyTop - 10);

      ctx.restore();

      // 3. Glass envelope rim outline
      traceEnvelope();
      ctx.strokeStyle = "rgba(180, 212, 238, 0.28)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Domed specular arc highlight
      ctx.strokeStyle = "rgba(225, 240, 255, 0.32)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, bodyTop, capR - 3, Math.PI * 1.12, Math.PI * 1.48);
      ctx.stroke();

      // 4. Heavy brass/gunmetal socket collar & cooling fins
      const sockX = left - 3;
      const sockW = w + 6;
      const sockGrad = ctx.createLinearGradient(sockX, bodyBot, sockX + sockW, bodyBot);
      sockGrad.addColorStop(0, "#12171e");
      sockGrad.addColorStop(0.26, "#465160");
      sockGrad.addColorStop(0.55, "#232a35");
      sockGrad.addColorStop(0.82, "#594836"); // subtle brass tint reflection
      sockGrad.addColorStop(1, "#0d1117");
      ctx.fillStyle = sockGrad;
      drawRoundedRect(ctx, sockX, bodyBot - 2, sockW, socketH + 2, 3);
      ctx.fill();

      // Thin warm brass collar band catching filament glow
      ctx.fillStyle = `rgba(218, 152, 68, ${0.42 + 0.18 * level})`;
      ctx.fillRect(sockX + 2, bodyBot, sockW - 4, 2.5);

      // Cooling fin slits
      if (tube.role === "bank") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        for (let fy = bodyBot + 7; fy < y + h - 4; fy += 6) {
          ctx.fillRect(sockX + 2, fy, sockW - 4, 2);
        }
      }

      ctx.restore();
    }

    _renderConsoleDisplays(ctx, c, elapsed) {
      const screenW = Math.max(46, c.w * 0.56);
      const screenH = Math.max(38, c.h - 24);
      const sx = c.x + 10;
      const sy = c.y + 12;

      const isAmber = c.accent === "amber";
      const mainColor = isAmber ? "#ffb347" : "#5fe2e8";
      const dimGrid = isAmber ? "rgba(255, 165, 64, 0.12)" : "rgba(95, 226, 232, 0.12)";

      ctx.save();

      // Oscilloscope graticule grid
      ctx.save();
      drawRoundedRect(ctx, sx, sy, screenW, screenH, 4);
      ctx.clip();

      ctx.strokeStyle = dimGrid;
      ctx.lineWidth = 1;
      for (let gx = sx + 10; gx < sx + screenW; gx += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, sy);
        ctx.lineTo(gx, sy + screenH);
        ctx.stroke();
      }
      for (let gy = sy + 10; gy < sy + screenH; gy += 12) {
        ctx.beginPath();
        ctx.moveTo(sx, gy);
        ctx.lineTo(sx + screenW, gy);
        ctx.stroke();
      }

      // Live harmonic waveform trace
      const midY = sy + screenH * 0.5;
      const amp = screenH * 0.28;
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= screenW; i += 2) {
        const u = i / screenW;
        const val =
          Math.sin(u * Math.PI * 4 - elapsed * 2.8 + c.phase) * 0.65 +
          Math.sin(u * Math.PI * 9 + elapsed * 4.2) * 0.25 +
          Math.cos(u * Math.PI * 2 - elapsed * 1.1) * 0.15;
        const wy = midY + val * amp;
        if (i === 0) ctx.moveTo(sx + i, wy);
        else ctx.lineTo(sx + i, wy);
      }
      ctx.stroke();

      // Soft CRT scanline glow
      ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
      for (let ly = sy; ly < sy + screenH; ly += 3) {
        ctx.fillRect(sx, ly, screenW, 1);
      }
      ctx.restore();

      // Right side analog dial gauge & segmented LED bars
      const rightX = sx + screenW + 10;
      const rightW = c.x + c.w - 10 - rightX;
      if (rightW >= 34) {
        const dialR = Math.min(rightW * 0.44, screenH * 0.34, 22);
        const dialX = rightX + rightW * 0.5;
        const dialY = sy + dialR + 4;

        // Dial bezel
        ctx.fillStyle = "#0a0e14";
        ctx.beginPath();
        ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#485566";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Scale arc & warning red zone
        ctx.strokeStyle = "rgba(215, 225, 238, 0.45)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(dialX, dialY, dialR - 4, Math.PI * 0.8, Math.PI * 2.2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 92, 58, 0.72)";
        ctx.beginPath();
        ctx.arc(dialX, dialY, dialR - 4, Math.PI * 1.85, Math.PI * 2.2);
        ctx.stroke();

        // Animated dial needle
        const needleVal = 0.55 + Math.sin(elapsed * 2.3 + c.phase) * 0.22 + Math.sin(elapsed * 7.1) * 0.04;
        const needleAngle = lerp(Math.PI * 0.85, Math.PI * 2.12, clamp(needleVal, 0, 1));
        ctx.strokeStyle = "#ffb85c";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(dialX, dialY);
        ctx.lineTo(
          dialX + Math.cos(needleAngle) * (dialR - 5),
          dialY + Math.sin(needleAngle) * (dialR - 5)
        );
        ctx.stroke();

        // Center cap pin
        ctx.fillStyle = "#d0dae6";
        ctx.beginPath();
        ctx.arc(dialX, dialY, 2, 0, Math.PI * 2);
        ctx.fill();

        // Segmented status LEDs below dial
        const ledY = dialY + dialR + 10;
        if (ledY + 6 < c.y + c.h - 6) {
          const ledCount = 4;
          const gap = 3;
          const ledW = Math.min(8, (rightW - gap * (ledCount - 1)) / ledCount);
          const startX = dialX - (ledCount * ledW + (ledCount - 1) * gap) * 0.5;
          for (let i = 0; i < ledCount; i++) {
            const on = Math.sin(elapsed * (2 + i * 0.8) + c.phase + i * 1.3) > -0.25;
            ctx.fillStyle = on
              ? i === ledCount - 1
                ? "#5fe2e8"
                : "#ffaa40"
              : "rgba(65, 78, 92, 0.45)";
            ctx.fillRect(startX + i * (ledW + gap), ledY, ledW, 4);
          }
        }
      }

      ctx.restore();
    }

    _renderDust(ctx, elapsed, ox, oy) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const p of this.dust) {
        const twinkle = 0.6 + 0.4 * Math.sin(elapsed * 2.1 + p.phase);
        const a = p.alpha * twinkle;
        const x = p.x + ox * (p.r * 0.35);
        const y = p.y + oy * (p.r * 0.35);

        ctx.fillStyle = p.warm
          ? `rgba(255, 200, 118, ${a})`
          : `rgba(148, 224, 240, ${a * 0.8})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderVignette(ctx, w, h, L) {
      const outer = Math.max(w, h) * 0.78;
      const vig = ctx.createRadialGradient(L.cx, L.cy, L.apertureOuterR * 0.85, L.cx, L.cy, outer);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(0.68, "rgba(2, 4, 7, 0.22)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.72)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }
  }

  window.LabBackground = LabBackground;
})();
