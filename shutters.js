"use strict";

/**
 * Moving Shutter Blades & Dynamic Light-Path Occlusion System
 * - Machined dark-steel shutter blades sliding along recessed guide rails.
 * - Continuously oscillates to open and close light corridors across the chamber.
 * - Provides fast line-of-sight & raycast occlusion so active aperture beams
 *   stop cleanly at closed shutters and cast real dynamic shadow paths.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const rX = bx - ax;
    const rY = by - ay;
    const sX = dx - cx;
    const sY = dy - cy;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-6) return null;

    const u = ((cx - ax) * rY - (cy - ay) * rX) / denom;
    const t = ((cx - ax) * sY - (cy - ay) * sX) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        t,
        u,
        x: ax + t * rX,
        y: ay + t * rY,
      };
    }
    return null;
  }

  class ShutterBlades {
    constructor() {
      this.blades = [];
      this.sector = 1;
      this.hitPoints = [];
    }

    resize(width, height, layout, sector = 1) {
      this.sector = sector;
      const cx = layout ? layout.cx : width * 0.5;
      const cy = layout ? layout.cy : height * 0.45;
      const ceilingY = layout ? layout.ceilingY : 76;
      const floorY = layout ? layout.floorY : height * 0.8;
      const spanH = Math.max(200, floorY - ceilingY);

      if (sector === 3 && layout && layout.leftPierX && layout.rightPierX) {
        // Sector 03: 5 staggered corridor shutter gates requiring precise timing sequences
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        const gapHalfH = layout.gapHalfH || 74;
        this.blades = [
          {
            railX1: lp, railY1: cy - gapHalfH * 1.18,
            railX2: lp, railY2: cy + gapHalfH * 1.18,
            length: gapHalfH * 0.85, thickness: 11, pos: 0.5,
            speed: 0.92, phase: 0, mode: "snap", accent: "amber",
          },
          {
            railX1: rp, railY1: cy - gapHalfH * 1.18,
            railX2: rp, railY2: cy + gapHalfH * 1.18,
            length: gapHalfH * 0.85, thickness: 11, pos: 0.5,
            speed: 0.92, phase: Math.PI * 0.65, mode: "snap", accent: "cyan",
          },
          {
            railX1: cx - Math.min(220, width * 0.16), railY1: cy - spanH * 0.16,
            railX2: cx + Math.min(220, width * 0.16), railY2: cy - spanH * 0.16,
            length: 108, thickness: 10, pos: 0.5,
            speed: 0.84, phase: Math.PI * 0.35, mode: "snap", accent: "cyan",
          },
          {
            railX1: cx - Math.min(220, width * 0.16), railY1: cy + spanH * 0.22,
            railX2: cx + Math.min(220, width * 0.16), railY2: cy + spanH * 0.22,
            length: 108, thickness: 10, pos: 0.5,
            speed: 0.84, phase: Math.PI * 1.25, mode: "snap", accent: "amber",
          },
          {
            railX1: cx, railY1: ceilingY + spanH * 0.12,
            railX2: cx, railY2: floorY - spanH * 0.12,
            length: 92, thickness: 10, pos: 0.5,
            speed: 1.05, phase: Math.PI * 0.9, mode: "snap", accent: "amber",
          },
        ];
      } else if (sector === 2 && layout && layout.leftPierX && layout.rightPierX) {
        // Sector 02: 4 split-lane shutters gating the crossover archways & outer corridors
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        const gapHalfH = layout.gapHalfH || 78;
        this.blades = [
          {
            railX1: lp,
            railY1: cy - gapHalfH * 1.1,
            railX2: lp,
            railY2: cy + gapHalfH * 1.1,
            length: gapHalfH * 0.72,
            thickness: 10,
            pos: 0.5,
            speed: 0.78,
            phase: 0,
            accent: "amber",
          },
          {
            railX1: rp,
            railY1: cy - gapHalfH * 1.1,
            railX2: rp,
            railY2: cy + gapHalfH * 1.1,
            length: gapHalfH * 0.72,
            thickness: 10,
            pos: 0.5,
            speed: 0.88,
            phase: Math.PI,
            accent: "cyan",
          },
          {
            railX1: cx - Math.min(180, width * 0.14),
            railY1: cy - spanH * 0.24,
            railX2: cx + Math.min(180, width * 0.14),
            railY2: cy - spanH * 0.24,
            length: 96,
            thickness: 9,
            pos: 0.5,
            speed: 0.42,
            phase: Math.PI * 0.5,
            accent: "cyan",
          },
          {
            railX1: cx - Math.min(180, width * 0.14),
            railY1: cy + spanH * 0.26,
            railX2: cx + Math.min(180, width * 0.14),
            railY2: cy + spanH * 0.26,
            length: 96,
            thickness: 9,
            pos: 0.5,
            speed: 0.48,
            phase: Math.PI * 1.5,
            accent: "amber",
          },
        ];
      } else {
        // Sector 01: 3 central chamber shutters that sweep between the dual apertures
        const halfRail = Math.min(120, spanH * 0.34);
        this.blades = [
          {
            railX1: cx,
            railY1: cy - halfRail * 1.15,
            railX2: cx,
            railY2: cy + halfRail * 1.15,
            length: clamp(halfRail * 0.78, 56, 98),
            thickness: 11,
            pos: 0.5,
            speed: 0.74,
            phase: 0,
            accent: "amber",
          },
          {
            railX1: cx - Math.min(260, width * 0.22),
            railY1: ceilingY + spanH * 0.18,
            railX2: cx - Math.min(60, width * 0.06),
            railY2: ceilingY + spanH * 0.18,
            length: 84,
            thickness: 9,
            pos: 0.5,
            speed: 0.44,
            phase: Math.PI * 0.4,
            accent: "cyan",
          },
          {
            railX1: cx + Math.min(60, width * 0.06),
            railY1: floorY - spanH * 0.18,
            railX2: cx + Math.min(260, width * 0.22),
            railY2: floorY - spanH * 0.18,
            length: 84,
            thickness: 9,
            pos: 0.5,
            speed: 0.47,
            phase: Math.PI * 1.2,
            accent: "amber",
          },
        ];
      }

      this._updateBladeEndpoints(0);
    }

    _updateBladeEndpoints(elapsed) {
      for (const b of this.blades) {
        const raw = Math.sin(elapsed * b.speed + b.phase);
        // "snap" mode creates sharper timed transitions with brief open/closed dwells
        const shaped =
          b.mode === "snap"
            ? Math.tanh(raw * 2.8) / Math.tanh(2.8)
            : raw;
        const osc = 0.5 + 0.5 * shaped;
        b.pos = osc;

        const rdx = b.railX2 - b.railX1;
        const rdy = b.railY2 - b.railY1;
        const rLen = Math.hypot(rdx, rdy) || 1;
        const ux = rdx / rLen;
        const uy = rdy / rLen;

        const travel = Math.max(0, rLen - b.length);
        const startOffset = b.pos * travel;

        b.x1 = b.railX1 + ux * startOffset;
        b.y1 = b.railY1 + uy * startOffset;
        b.x2 = b.x1 + ux * Math.min(b.length, rLen);
        b.y2 = b.y1 + uy * Math.min(b.length, rLen);
        b.ux = ux;
        b.uy = uy;
      }
    }

    update(dt, elapsed) {
      this._updateBladeEndpoints(elapsed);
      this.hitPoints.length = 0;
    }

    /**
     * Returns true if any moving shutter blade blocks the light path from (x1, y1) to (x2, y2).
     */
    isLineBlocked(x1, y1, x2, y2) {
      for (const b of this.blades) {
        if (segmentsIntersect(x1, y1, x2, y2, b.x1, b.y1, b.x2, b.y2)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Casts a ray from (ox, oy) at `angle` up to `maxLen`.
     * Returns the clipped distance to the nearest shutter blade.
     */
    raycast(ox, oy, angle, maxLen) {
      const ex = ox + Math.cos(angle) * maxLen;
      const ey = oy + Math.sin(angle) * maxLen;
      let bestDist = maxLen;
      let hit = null;

      for (const b of this.blades) {
        const res = segmentsIntersect(ox, oy, ex, ey, b.x1, b.y1, b.x2, b.y2);
        if (res) {
          const d = res.t * maxLen;
          if (d < bestDist) {
            bestDist = d;
            hit = { x: res.x, y: res.y, dist: d, accent: b.accent };
          }
        }
      }

      if (hit) {
        this.hitPoints.push(hit);
      }
      return bestDist;
    }

    render(ctx) {
      ctx.save();
      for (const b of this.blades) {
        const isAmber = b.accent === "amber";

        // Recessed guide rail track
        ctx.strokeStyle = "rgba(8, 12, 18, 0.85)";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.railX1, b.railY1);
        ctx.lineTo(b.railX2, b.railY2);
        ctx.stroke();

        ctx.strokeStyle = isAmber
          ? "rgba(255, 178, 76, 0.16)"
          : "rgba(99, 226, 232, 0.16)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // End stops
        for (const pt of [
          { x: b.railX1, y: b.railY1 },
          { x: b.railX2, y: b.railY2 },
        ]) {
          ctx.fillStyle = "#2b3646";
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Shutter blade body drop shadow
        ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
        ctx.lineWidth = b.thickness + 4;
        ctx.lineCap = "butt";
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1 + 2);
        ctx.lineTo(b.x2, b.y2 + 2);
        ctx.stroke();

        // Machined armored steel shutter blade
        ctx.strokeStyle = "#263242";
        ctx.lineWidth = b.thickness;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        // Dark recessed center seam
        ctx.strokeStyle = "#0e131a";
        ctx.lineWidth = Math.max(3, b.thickness * 0.45);
        ctx.beginPath();
        ctx.moveTo(b.x1 + b.ux * 4, b.y1 + b.uy * 4);
        ctx.lineTo(b.x2 - b.ux * 4, b.y2 - b.uy * 4);
        ctx.stroke();

        // Glowing leading-edge safety strip
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = isAmber
          ? "rgba(255, 186, 82, 0.75)"
          : "rgba(99, 226, 232, 0.75)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Bright flare spots where active light beams strike a shutter blade
      if (this.hitPoints.length > 0) {
        ctx.globalCompositeOperation = "lighter";
        for (const h of this.hitPoints) {
          const g = ctx.createRadialGradient(h.x, h.y, 1, h.x, h.y, 20);
          g.addColorStop(0, "rgba(255, 248, 222, 0.85)");
          g.addColorStop(0.45, h.accent === "cyan" ? "rgba(99, 226, 232, 0.35)" : "rgba(255, 168, 56, 0.35)");
          g.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(h.x, h.y, 20, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  window.ShutterBlades = ShutterBlades;
})();
