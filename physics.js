"use strict";

/**
 * Angled Bumper Walls & 2D Elastic Rebound Physics System
 * - Machined angled steel bumper walls with energized tungsten/cyan contact strips.
 * - Substepped exact circle-vs-capsule segment collision & elastic velocity reflection.
 * - Dynamic rebounding tungsten orbs that bounce off angled walls, arena bounds,
 *   each other (momentum transfer), and the controllable player silhouette.
 * - Player smoothly slides along bumpers when walking and rebounds crisply on dash.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 0.0001) {
      return { x: ax, y: ay, t: 0 };
    }
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return {
      x: ax + abx * t,
      y: ay + aby * t,
      t,
    };
  }

  class BumperPhysics {
    constructor() {
      this.walls = [];
      this.orbs = [];
      this.sparks = [];
      this.bounds = { minX: 28, maxX: 1252, minY: 96, maxY: 698 };
      this.maxOrbs = 10;
      this.maxOrbSpeed = 580;
      this.minOrbSpeed = 120;
    }

    resize(width, height, layout, sector = 1) {
      const ceilingY = layout ? layout.ceilingY : 76;
      const cx = layout ? layout.cx : width * 0.5;
      const cy = layout ? layout.cy : height * 0.45;
      const outerR = layout ? layout.apertureOuterR : Math.min(width, height) * 0.22;

      this.bounds = {
        minX: 20,
        maxX: Math.max(40, width - 20),
        minY: ceilingY + 12,
        maxY: Math.max(ceilingY + 100, height - 18),
      };

      const b = this.bounds;
      const compact = width < 820;
      const cornerX = clamp((b.maxX - b.minX) * 0.145, 74, 185);
      const cornerY = clamp((b.maxY - b.minY) * 0.19, 68, 138);

      const walls = [];

      if (sector === 3 && layout && layout.leftPierX && layout.rightPierX) {
        // Sector 03: Advanced multi-room indirect rebound network
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        const hs = layout.hSplitY || cy;
        const dx = 62;
        walls.push(
          // 4 outer corner angled bank bumpers
          { x1: b.minX + 12, y1: b.minY + cornerY * 0.78, x2: b.minX + cornerX * 0.78, y2: b.minY + 12, radius: 7.5, restitution: 1.12, color: "cyan", hitFlash: 0, recoil: 0 },
          { x1: b.maxX - cornerX * 0.78, y1: b.minY + 12, x2: b.maxX - 12, y2: b.minY + cornerY * 0.78, radius: 7.5, restitution: 1.12, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: b.minX + 12, y1: b.maxY - cornerY * 0.78, x2: b.minX + cornerX * 0.78, y2: b.maxY - 12, radius: 7.5, restitution: 1.12, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: b.maxX - cornerX * 0.78, y1: b.maxY - 12, x2: b.maxX - 12, y2: b.maxY - cornerY * 0.78, radius: 7.5, restitution: 1.12, color: "cyan", hitFlash: 0, recoil: 0 },
          // Horizontal upper/lower room dividers with open central nexus archways
          { x1: b.minX + 16, y1: hs, x2: Math.max(b.minX + 60, lp - 36), y2: hs, radius: 7, restitution: 1.08, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: Math.min(b.maxX - 60, rp + 36), y1: hs, x2: b.maxX - 16, y2: hs, radius: 7, restitution: 1.08, color: "cyan", hitFlash: 0, recoil: 0 },
          // 4 angled room-corner indirect ricochet deflectors (cross-bank paths between rooms)
          { x1: lp - dx, y1: b.minY + 56, x2: lp - 12, y2: b.minY + 108, radius: 6.5, restitution: 1.18, color: "cyan", hitFlash: 0, recoil: 0 },
          { x1: rp + dx, y1: b.minY + 56, x2: rp + 12, y2: b.minY + 108, radius: 6.5, restitution: 1.18, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: lp - dx, y1: b.maxY - 56, x2: lp - 12, y2: b.maxY - 108, radius: 6.5, restitution: 1.18, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: rp + dx, y1: b.maxY - 56, x2: rp + 12, y2: b.maxY - 108, radius: 6.5, restitution: 1.18, color: "cyan", hitFlash: 0, recoil: 0 },
          // Central angled slingshot kickers flanking the nexus
          { x1: cx - 56, y1: cy + 72, x2: cx - 14, y2: cy + 104, radius: 6.5, restitution: 1.2, color: "amber", hitFlash: 0, recoil: 0 },
          { x1: cx + 56, y1: cy + 72, x2: cx + 14, y2: cy + 104, radius: 6.5, restitution: 1.2, color: "cyan", hitFlash: 0, recoil: 0 }
        );
      } else if (sector === 2 && layout && layout.leftPierX && layout.rightPierX) {
        // Chamber 02: Split-Lane Containment Array deflector layout
        const gapHalfH = layout.gapHalfH || 78;
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        const floorY = layout.floorY || b.maxY;

        // Steep outer corner deflectors framing both outer lanes
        walls.push(
          {
            x1: b.minX + 10,
            y1: b.minY + cornerY * 0.85,
            x2: b.minX + cornerX * 0.82,
            y2: b.minY + 10,
            radius: 7.5,
            restitution: 1.08,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.maxX - cornerX * 0.82,
            y1: b.minY + 10,
            x2: b.maxX - 10,
            y2: b.minY + cornerY * 0.85,
            radius: 7.5,
            restitution: 1.08,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.minX + 10,
            y1: b.maxY - cornerY * 0.85,
            x2: b.minX + cornerX * 0.9,
            y2: b.maxY - 12,
            radius: 7.5,
            restitution: 1.1,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.maxX - cornerX * 0.9,
            y1: b.maxY - 12,
            x2: b.maxX - 10,
            y2: b.maxY - cornerY * 0.85,
            radius: 7.5,
            restitution: 1.1,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          },
          // Left split-lane vertical divider piers (upper & lower, leaving open center archway!)
          {
            x1: lp,
            y1: b.minY + 18,
            x2: lp,
            y2: Math.max(b.minY + 56, cy - gapHalfH - 12),
            radius: 9,
            restitution: 1.05,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: lp,
            y1: Math.min(floorY - 40, cy + gapHalfH + 12),
            x2: lp,
            y2: floorY - 10,
            radius: 9,
            restitution: 1.05,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          // Right split-lane vertical divider piers (upper & lower)
          {
            x1: rp,
            y1: b.minY + 18,
            x2: rp,
            y2: Math.max(b.minY + 56, cy - gapHalfH - 12),
            radius: 9,
            restitution: 1.05,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: rp,
            y1: Math.min(floorY - 40, cy + gapHalfH + 12),
            x2: rp,
            y2: floorY - 10,
            radius: 9,
            restitution: 1.05,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          }
        );

        // Angled top crossover chevron kickers + lower inverted splitter + outer lane banks
        if (!compact) {
          const lp = layout.leftPierX;
          const rp = layout.rightPierX;
          walls.push(
            {
              x1: cx - 72,
              y1: b.minY + 26,
              x2: cx - 18,
              y2: b.minY + 62,
              radius: 7,
              restitution: 1.15,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: cx + 72,
              y1: b.minY + 26,
              x2: cx + 18,
              y2: b.minY + 62,
              radius: 7,
              restitution: 1.15,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            // Lower inverted V-splitter directing orbs outward into Left & Right lanes
            {
              x1: cx - 68,
              y1: b.maxY - 30,
              x2: cx - 14,
              y2: b.maxY - 68,
              radius: 7,
              restitution: 1.16,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: cx + 68,
              y1: b.maxY - 30,
              x2: cx + 14,
              y2: b.maxY - 68,
              radius: 7,
              restitution: 1.16,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            // Outer-lane angled bank deflectors aimed toward the center crossover archways
            {
              x1: b.minX + 18,
              y1: cy - 36,
              x2: Math.min(lp - 88, b.minX + 82),
              y2: cy + 28,
              radius: 6.5,
              restitution: 1.14,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: b.maxX - 18,
              y1: cy - 36,
              x2: Math.max(rp + 88, b.maxX - 82),
              y2: cy + 28,
              radius: 6.5,
              restitution: 1.14,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            }
          );
        }
      } else {
        // Chamber 01: Classic Vacuum Tube Bay deflectors
        walls.push(
          {
            x1: b.minX + 12,
            y1: b.minY + cornerY,
            x2: b.minX + cornerX,
            y2: b.minY + 12,
            radius: 8,
            restitution: 1.06,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.maxX - cornerX,
            y1: b.minY + 12,
            x2: b.maxX - 12,
            y2: b.minY + cornerY,
            radius: 8,
            restitution: 1.06,
            color: "amber",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.minX + 12,
            y1: b.maxY - cornerY * 1.08,
            x2: b.minX + cornerX * 1.15,
            y2: b.maxY - 14,
            radius: 8,
            restitution: 1.08,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          },
          {
            x1: b.maxX - cornerX * 1.15,
            y1: b.maxY - 14,
            x2: b.maxX - 12,
            y2: b.maxY - cornerY * 1.08,
            radius: 8,
            restitution: 1.08,
            color: "cyan",
            hitFlash: 0,
            recoil: 0,
          }
        );

        if (!compact) {
          const kickerOffset = clamp(outerR * 1.56, 220, width * 0.34);
          const kickerH = clamp((b.maxY - b.minY) * 0.17, 72, 118);
          const leftX = Math.max(b.minX + 90, cx - kickerOffset);
          const rightX = Math.min(b.maxX - 90, cx + kickerOffset);
          const midY = clamp(cy + outerR * 0.36, b.minY + 160, b.maxY - 160);

          walls.push(
            {
              x1: leftX - 16,
              y1: midY - kickerH * 0.45,
              x2: leftX + 24,
              y2: midY + kickerH * 0.55,
              radius: 7.5,
              restitution: 1.14,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: rightX + 16,
              y1: midY - kickerH * 0.45,
              x2: rightX - 24,
              y2: midY + kickerH * 0.55,
              radius: 7.5,
              restitution: 1.14,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            // Upper-side counter-angled rails (opposite pitch for varied cross-chamber rebounds)
            {
              x1: leftX + 22,
              y1: b.minY + 58,
              x2: leftX - 26,
              y2: b.minY + 114,
              radius: 6.5,
              restitution: 1.16,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: rightX - 22,
              y1: b.minY + 58,
              x2: rightX + 26,
              y2: b.minY + 114,
              radius: 6.5,
              restitution: 1.16,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            // Upper center V-wedge splitter (deflects rising orbs outward left/right)
            {
              x1: cx - 64,
              y1: b.minY + 34,
              x2: cx - 10,
              y2: b.minY + 72,
              radius: 6.5,
              restitution: 1.18,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: cx + 64,
              y1: b.minY + 34,
              x2: cx + 10,
              y2: b.minY + 72,
              radius: 6.5,
              restitution: 1.18,
              color: "amber",
              hitFlash: 0,
              recoil: 0,
            },
            // Lower shallow twin ramps (bounces orbs upward toward the dual apertures)
            {
              x1: cx - 120,
              y1: b.maxY - 56,
              x2: cx - 44,
              y2: b.maxY - 26,
              radius: 6.5,
              restitution: 1.15,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            },
            {
              x1: cx + 120,
              y1: b.maxY - 56,
              x2: cx + 44,
              y2: b.maxY - 26,
              radius: 6.5,
              restitution: 1.15,
              color: "cyan",
              hitFlash: 0,
              recoil: 0,
            }
          );
        }
      }

      // Precompute outward unit normals for crisp drawing & fallback collision resolution
      for (const w of walls) {
        const dx = w.x2 - w.x1;
        const dy = w.y2 - w.y1;
        const len = Math.hypot(dx, dy) || 1;
        w.nx = -dy / len;
        w.ny = dx / len;
        w.len = len;
        w.lastHitX = (w.x1 + w.x2) * 0.5;
        w.lastHitY = (w.y1 + w.y2) * 0.5;
      }

      this.walls = walls;

      // Keep existing orbs safely inside updated bounds
      for (const orb of this.orbs) {
        orb.x = clamp(orb.x, b.minX + orb.radius, b.maxX - orb.radius);
        orb.y = clamp(orb.y, b.minY + orb.radius, b.maxY - orb.radius);
      }

      if (this.orbs.length === 0) {
        this._seedInitialOrbs(cx, cy, outerR);
      }
    }

    _seedInitialOrbs(cx, cy, outerR) {
      const presets = [
        { ox: -outerR * 0.92, oy: -outerR * 0.72, vx: 235, vy: 145, color: "amber", r: 10 },
        { ox: outerR * 0.92, oy: -outerR * 0.65, vx: -215, vy: 165, color: "cyan", r: 9.5 },
        { ox: -outerR * 0.85, oy: outerR * 0.75, vx: 190, vy: -205, color: "cyan", r: 9 },
        { ox: outerR * 0.88, oy: outerR * 0.68, vx: -245, vy: -155, color: "amber", r: 10.5 },
      ];

      for (const p of presets) {
        this.spawnOrb(
          clamp(cx + p.ox, this.bounds.minX + 40, this.bounds.maxX - 40),
          clamp(cy + p.oy, this.bounds.minY + 40, this.bounds.maxY - 40),
          p.vx,
          p.vy,
          p.color,
          p.r
        );
      }
    }

    spawnOrb(x, y, vx, vy, color, radius = 9.5) {
      if (this.orbs.length >= this.maxOrbs) {
        this.orbs.shift();
      }
      const speed = Math.hypot(vx, vy);
      const safeVx = speed < 10 ? 220 : vx;
      const safeVy = speed < 10 ? -160 : vy;
      const chosenColor = color || (Math.random() > 0.5 ? "amber" : "cyan");

      this.orbs.push({
        x,
        y,
        vx: safeVx,
        vy: safeVy,
        radius,
        mass: radius * radius,
        color: chosenColor,
        flash: 0,
        trail: [],
      });
    }

    spawnRandomOrb(originX, originY) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 240 + Math.random() * 140;
      this.spawnOrb(
        clamp(originX, this.bounds.minX + 36, this.bounds.maxX - 36),
        clamp(originY, this.bounds.minY + 36, this.bounds.maxY - 36),
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        null,
        9 + Math.random() * 2.5
      );
      this._emitSparks(originX, originY, 0, -1, "cyan", 8);
    }

    /**
     * Resolves player collision against all angled bumper walls.
     * - Smooth sliding when walking.
     * - Energetic elastic rebound when dashing.
     */
    resolvePlayerCollisions(player) {
      const isDashing = player.dashTimer > 0;
      const px = player.x;
      const py = player.y - player.bodyHeight * 0.42;
      const pr = player.radius;

      let outX = px;
      let outY = py;

      for (const wall of this.walls) {
        const hit = closestPointOnSegment(outX, outY, wall.x1, wall.y1, wall.x2, wall.y2);
        const dx = outX - hit.x;
        const dy = outY - hit.y;
        const dist = Math.hypot(dx, dy);
        const minDist = pr + wall.radius;

        if (dist < minDist) {
          const nx = dist > 0.0001 ? dx / dist : wall.nx;
          const ny = dist > 0.0001 ? dy / dist : wall.ny;
          const overlap = minDist - dist;

          // Push player cleanly outside angled wall
          outX += nx * (overlap + 0.5);
          outY += ny * (overlap + 0.5);

          const vn = player.vx * nx + player.vy * ny;
          if (vn < 0) {
            if (isDashing) {
              // Crisp pinball rebound off angled bumper during dash
              const e = Math.max(0.88, wall.restitution * 0.85);
              player.vx -= (1 + e) * vn * nx;
              player.vy -= (1 + e) * vn * ny;
              player.dashDirX = player.vx / (Math.hypot(player.vx, player.vy) || 1);
              player.dashDirY = player.vy / (Math.hypot(player.vx, player.vy) || 1);
              wall.hitFlash = 1;
              wall.recoil = 1;
              wall.lastHitX = hit.x;
              wall.lastHitY = hit.y;
              this._emitSparks(hit.x + nx * wall.radius, hit.y + ny * wall.radius, nx, ny, wall.color, 11);
            } else {
              // Smooth tangent slide when walking normally
              player.vx -= vn * nx;
              player.vy -= vn * ny;
              wall.hitFlash = Math.max(wall.hitFlash, 0.35);
            }
          }
        }
      }

      player.x = outX;
      player.y = outY + player.bodyHeight * 0.42;
    }

    update(dt, player, aperture) {
      // Decay bumper flash & recoil animations
      for (const w of this.walls) {
        w.hitFlash = Math.max(0, w.hitFlash - dt * 3.4);
        w.recoil = Math.max(0, w.recoil - dt * 6.5);
      }

      // Substep integration (3 substeps) prevents fast orbs tunneling through angled walls
      const substeps = 3;
      const subDt = dt / substeps;
      const b = this.bounds;

      const playerCenterX = player ? player.x : -9999;
      const playerCenterY = player ? player.y - player.bodyHeight * 0.45 : -9999;
      const playerR = player ? player.radius + 4 : 0;

      for (let step = 0; step < substeps; step++) {
        // 1. Move orbs & check outer walls + angled bumper walls
        for (const orb of this.orbs) {
          orb.x += orb.vx * subDt;
          orb.y += orb.vy * subDt;

          // Subtle boost when bathed inside any active focused aperture light beam
          const activeList = aperture
            ? aperture.apertures
              ? aperture.apertures.filter((a) => a.isActive())
              : aperture.isActive()
                ? [aperture]
                : []
            : [];

          if (step === 0 && activeList.length > 0) {
            for (const ap of activeList) {
              const dx = orb.x - ap.cx;
              const dy = orb.y - ap.cy;
              const dist = Math.hypot(dx, dy);
              if (dist > 16) {
                const ang = Math.atan2(dy, dx);
                let diff = ((ang - ap.beamAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
                if (diff < -Math.PI) diff += Math.PI * 2;
                if (Math.abs(diff) <= ap.getBeamHalfAngle()) {
                  const push = 160 * (1.2 - ap.getFocus() * 0.6) * dt;
                  orb.vx += Math.cos(ang) * push;
                  orb.vy += Math.sin(ang) * push;
                  orb.flash = Math.max(orb.flash, 0.35);
                }
              }
            }
          }

          // Arena boundary rebound
          if (orb.x - orb.radius < b.minX) {
            orb.x = b.minX + orb.radius;
            orb.vx = Math.abs(orb.vx) * 0.96;
            orb.flash = 0.7;
            this._emitSparks(b.minX, orb.y, 1, 0, orb.color, 5);
          } else if (orb.x + orb.radius > b.maxX) {
            orb.x = b.maxX - orb.radius;
            orb.vx = -Math.abs(orb.vx) * 0.96;
            orb.flash = 0.7;
            this._emitSparks(b.maxX, orb.y, -1, 0, orb.color, 5);
          }

          if (orb.y - orb.radius < b.minY) {
            orb.y = b.minY + orb.radius;
            orb.vy = Math.abs(orb.vy) * 0.96;
            orb.flash = 0.7;
            this._emitSparks(orb.x, b.minY, 0, 1, orb.color, 5);
          } else if (orb.y + orb.radius > b.maxY) {
            orb.y = b.maxY - orb.radius;
            orb.vy = -Math.abs(orb.vy) * 0.96;
            orb.flash = 0.7;
            this._emitSparks(orb.x, b.maxY, 0, -1, orb.color, 5);
          }

          // Angled bumper wall elastic reflection
          for (const wall of this.walls) {
            const hit = closestPointOnSegment(orb.x, orb.y, wall.x1, wall.y1, wall.x2, wall.y2);
            const dx = orb.x - hit.x;
            const dy = orb.y - hit.y;
            const dist = Math.hypot(dx, dy);
            const minDist = orb.radius + wall.radius;

            if (dist < minDist) {
              const nx = dist > 0.0001 ? dx / dist : wall.nx;
              const ny = dist > 0.0001 ? dy / dist : wall.ny;
              const overlap = minDist - dist;

              orb.x += nx * (overlap + 0.4);
              orb.y += ny * (overlap + 0.4);

              const vn = orb.vx * nx + orb.vy * ny;
              if (vn < 0) {
                const e = wall.restitution;
                orb.vx -= (1 + e) * vn * nx;
                orb.vy -= (1 + e) * vn * ny;

                wall.hitFlash = 1;
                wall.recoil = 1;
                wall.lastHitX = hit.x;
                wall.lastHitY = hit.y;
                orb.flash = 1;

                this._emitSparks(
                  hit.x + nx * wall.radius,
                  hit.y + ny * wall.radius,
                  nx,
                  ny,
                  wall.color,
                  9
                );
              }
            }
          }

          // Player silhouette deflection (walking gently bats orbs; dashing launches them!)
          if (player) {
            const pdx = orb.x - playerCenterX;
            const pdy = orb.y - playerCenterY;
            const pDist = Math.hypot(pdx, pdy);
            const minPDist = orb.radius + playerR;
            if (pDist < minPDist && pDist > 0.0001) {
              const nx = pdx / pDist;
              const ny = pdy / pDist;
              const overlap = minPDist - pDist;
              orb.x += nx * (overlap + 0.5);
              orb.y += ny * (overlap + 0.5);

              const relVx = orb.vx - player.vx;
              const relVy = orb.vy - player.vy;
              const relVn = relVx * nx + relVy * ny;
              if (relVn < 0) {
                const boost = player.dashTimer > 0 ? 1.38 : 1.05;
                orb.vx -= (1 + boost) * relVn * nx;
                orb.vy -= (1 + boost) * relVn * ny;
                orb.flash = 1;
                this._emitSparks(
                  playerCenterX + nx * playerR,
                  playerCenterY + ny * playerR,
                  nx,
                  ny,
                  player.dashTimer > 0 ? "cyan" : orb.color,
                  8
                );
                if (aperture && player.dashTimer > 0) {
                  aperture.pulse(0.35);
                }
              }
            }
          }

          // Clamp orb speed gently so physics stays lively without runaway energy
          const speed = Math.hypot(orb.vx, orb.vy);
          if (speed > this.maxOrbSpeed) {
            const s = this.maxOrbSpeed / speed;
            orb.vx *= s;
            orb.vy *= s;
          } else if (speed < this.minOrbSpeed && speed > 0.01) {
            const s = this.minOrbSpeed / speed;
            orb.vx *= s;
            orb.vy *= s;
          }
        }

        // 2. Orb-vs-Orb elastic momentum transfer collisions
        for (let i = 0; i < this.orbs.length; i++) {
          for (let j = i + 1; j < this.orbs.length; j++) {
            const a = this.orbs[i];
            const c = this.orbs[j];
            const dx = c.x - a.x;
            const dy = c.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.radius + c.radius;
            if (dist < minDist && dist > 0.0001) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              c.x += nx * overlap;
              c.y += ny * overlap;

              const rvx = c.vx - a.vx;
              const rvy = c.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const e = 0.96;
                const invMassSum = 1 / a.mass + 1 / c.mass;
                const impulse = (-(1 + e) * velAlongNormal) / invMassSum;
                a.vx -= (impulse / a.mass) * nx;
                a.vy -= (impulse / a.mass) * ny;
                c.vx += (impulse / c.mass) * nx;
                c.vy += (impulse / c.mass) * ny;

                a.flash = 0.9;
                c.flash = 0.9;
                this._emitSparks((a.x + c.x) * 0.5, (a.y + c.y) * 0.5, nx, ny, "amber", 6);
              }
            }
          }
        }
      }

      // Update orb glow & smooth motion trail history
      for (const orb of this.orbs) {
        orb.flash = Math.max(0, orb.flash - dt * 3.8);
        orb.trail.push({ x: orb.x, y: orb.y });
        if (orb.trail.length > 10) {
          orb.trail.shift();
        }
      }

      // Update impact sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3.2 * dt);
        s.vy *= Math.exp(-3.2 * dt);
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
        }
      }
    }

    _emitSparks(x, y, nx, ny, color, count) {
      const baseAngle = Math.atan2(ny, nx);
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 1.65;
        const speed = 75 + Math.random() * 195;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(baseAngle + spread) * speed,
          vy: Math.sin(baseAngle + spread) * speed,
          r: 1.1 + Math.random() * 1.9,
          life: 0.24 + Math.random() * 0.28,
          maxLife: 0.52,
          color,
        });
      }
    }

    render(ctx) {
      this._renderWalls(ctx);
      this._renderOrbs(ctx);
      this._renderSparks(ctx);
    }

    _renderWalls(ctx) {
      for (const w of this.walls) {
        const isAmber = w.color === "amber";
        const flash = w.hitFlash;

        ctx.save();
        ctx.lineCap = "round";

        // Outer ambient impact glow on strike
        if (flash > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = isAmber
            ? `rgba(255, 162, 54, ${flash * 0.58})`
            : `rgba(99, 226, 232, ${flash * 0.58})`;
          ctx.lineWidth = w.radius * 3.8;
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.restore();
        }

        // Dark recessed drop shadow
        ctx.strokeStyle = "rgba(0, 0, 0, 0.78)";
        ctx.lineWidth = w.radius * 2 + 5;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1 + 3);
        ctx.lineTo(w.x2, w.y2 + 3);
        ctx.stroke();

        // Outer gunmetal steel bumper casing
        ctx.strokeStyle = "#263140";
        ctx.lineWidth = w.radius * 2;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        // Dark recessed inner channel
        ctx.strokeStyle = "#0e131a";
        ctx.lineWidth = Math.max(4, w.radius * 1.15);
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        // Glowing tungsten/cyan conductive rebound core strip
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = isAmber
          ? flash > 0.05
            ? `rgba(255, 240, 186, ${0.55 + flash * 0.45})`
            : "rgba(255, 174, 72, 0.56)"
          : flash > 0.05
            ? `rgba(218, 252, 255, ${0.55 + flash * 0.45})`
            : "rgba(99, 226, 232, 0.54)";
        ctx.lineWidth = 2.6 + flash * 2.2;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();
        ctx.restore();

        // Machined brass/steel end-cap mounting bolts
        const ends = [
          { x: w.x1, y: w.y1 },
          { x: w.x2, y: w.y2 },
        ];
        for (const e of ends) {
          ctx.fillStyle = "#161d26";
          ctx.beginPath();
          ctx.arc(e.x, e.y, w.radius + 1.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isAmber
            ? "rgba(218, 152, 68, 0.62)"
            : "rgba(110, 210, 225, 0.58)";
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.fillStyle = "#d8e0eb";
          ctx.beginPath();
          ctx.arc(e.x, e.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp impact ripple ring right at the rebound point
        if (flash > 0.1) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const ringR = 6 + (1 - flash) * 28;
          ctx.strokeStyle = isAmber
            ? `rgba(255, 220, 140, ${flash * 0.85})`
            : `rgba(176, 248, 255, ${flash * 0.85})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(w.lastHitX, w.lastHitY, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();
      }
    }

    _renderOrbs(ctx) {
      for (const orb of this.orbs) {
        const isAmber = orb.color === "amber";

        // Motion trail ribbon
        if (orb.trail.length > 1) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.lineCap = "round";
          for (let i = 1; i < orb.trail.length; i++) {
            const p0 = orb.trail[i - 1];
            const p1 = orb.trail[i];
            const frac = i / orb.trail.length;
            ctx.strokeStyle = isAmber
              ? `rgba(255, 168, 64, ${frac * 0.28})`
              : `rgba(99, 226, 232, ${frac * 0.28})`;
            ctx.lineWidth = Math.max(1.5, orb.radius * 1.15 * frac);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Outer ambient halo
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const haloR = orb.radius * (2.6 + orb.flash * 1.1);
        const halo = ctx.createRadialGradient(orb.x, orb.y, 1, orb.x, orb.y, haloR);
        if (isAmber) {
          halo.addColorStop(0, `rgba(255, 228, 164, ${0.42 + orb.flash * 0.35})`);
          halo.addColorStop(0.45, "rgba(255, 134, 28, 0.16)");
          halo.addColorStop(1, "rgba(255, 100, 16, 0)");
        } else {
          halo.addColorStop(0, `rgba(205, 250, 255, ${0.42 + orb.flash * 0.35})`);
          halo.addColorStop(0.45, "rgba(99, 226, 232, 0.16)");
          halo.addColorStop(1, "rgba(99, 226, 232, 0)");
        }
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Solid dark glass/steel sphere core with incandescent filament rim
        const sphereGrad = ctx.createRadialGradient(
          orb.x - orb.radius * 0.3,
          orb.y - orb.radius * 0.3,
          1,
          orb.x,
          orb.y,
          orb.radius
        );
        if (isAmber) {
          sphereGrad.addColorStop(0, "#fff8e0");
          sphereGrad.addColorStop(0.48, "#ffba52");
          sphereGrad.addColorStop(1, "#6b2b06");
        } else {
          sphereGrad.addColorStop(0, "#f2feff");
          sphereGrad.addColorStop(0.48, "#6ee4ea");
          sphereGrad.addColorStop(1, "#0d4a52");
        }
        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isAmber ? "#ffe7b0" : "#ccfaff";
        ctx.lineWidth = 1.2 + orb.flash * 0.8;
        ctx.stroke();
      }
    }

    _renderSparks(ctx) {
      if (this.sparks.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const s of this.sparks) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle =
          s.color === "cyan"
            ? `rgba(148, 244, 252, ${a * 0.92})`
            : `rgba(255, 214, 128, ${a * 0.95})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  window.BumperPhysics = BumperPhysics;
})();
