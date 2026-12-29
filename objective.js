"use strict";

/**
 * Dual Silhouette Capture Objective
 * - Spawns TWO separate glowing holographic target silhouettes:
 *     - ALPHA (cyan) on the left side / left split lane
 *     - BETA (amber) on the right side / right split lane
 * - Both targets rebound smoothly off chamber bounds, angled bumper walls,
 *   split-lane divider piers, and each other.
 * - Capture progress fills independently per target when intercepted by the
 *   player OR illuminated by the active focused tungsten aperture beam
 *   (you can capture them one by one or both simultaneously!).
 * - Completing both triggers a triumphant celebration and success card.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 0.0001) return { x: ax, y: ay };
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t };
  }

  class CaptureObjective {
    constructor(options = {}) {
      this.timeLimit = options.timeLimit || 45;
      this.timeRemaining = this.timeLimit;
      this.elapsed = 0;
      this.status = "active"; // "active" | "success" | "timeout"
      this.sector = 1;
      this.onNextSector = options.onNextSector || null;
      this.layout = null;
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.bounds = { minX: 48, maxX: 1232, minY: 110, maxY: 660 };

      // Two separate silhouette targets
      this.targets = [];
      this.burstParticles = [];
      this.shockRings = [];

      // DOM HUD & notification references
      this.hudEl = document.getElementById("objectiveHud");
      this.labelEl = document.getElementById("objectiveLabel");
      this.timerEl = document.getElementById("objectiveTimer");
      this.fillEl = document.getElementById("objectiveProgressFill");
      this.pctEl = document.getElementById("objectivePct");
      this.noticeEl = document.getElementById("objectiveNotice");
      this.noticeTitleEl = document.getElementById("objectiveNoticeTitle");
      this.noticeSubEl = document.getElementById("objectiveNoticeSub");
      this.noticeStatsEl = document.getElementById("objectiveNoticeStats");
      this.scoreEl = document.getElementById("objectiveScoreRow");
      this.checklistEl = document.getElementById("objectiveChecklist");
      this.retryBtnEl = document.getElementById("objectiveRetryBtn");
      this.bestScores = {};
      this.nextBtnEl = document.getElementById("objectiveNextBtn");

      if (this.retryBtnEl) {
        this.retryBtnEl.addEventListener("click", (event) => {
          event.stopPropagation();
          if (window.LabAudio) window.LabAudio.playClick();
          this.reset();
        });
      }
      if (this.nextBtnEl) {
        this.nextBtnEl.addEventListener("click", (event) => {
          event.stopPropagation();
          if (typeof this.onNextSector === "function") {
            this.onNextSector();
          }
        });
      }
    }

    _spawnPositions(layout, width, height) {
      const cx = layout ? layout.cx : width * 0.5;
      const cy = layout ? layout.cy : height * 0.45;
      const outerR = layout ? layout.apertureOuterR : 180;
      const b = this.bounds;

      // Sector 03: Final 4-target multi-room challenge (one in each interconnected chamber)
      if (this.sector === 3 && layout && layout.leftPierX && layout.rightPierX) {
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        const hs = layout.hSplitY || cy;
        return [
          { x: clamp(lp * 0.5, b.minX + 34, lp - 36), y: clamp((b.minY + hs) * 0.5, b.minY + 34, hs - 30), vx: 148, vy: 122 },
          { x: clamp(rp + (width - rp) * 0.5, rp + 36, b.maxX - 34), y: clamp((b.minY + hs) * 0.5, b.minY + 34, hs - 30), vx: -152, vy: 126 },
          { x: clamp(lp * 0.5, b.minX + 34, lp - 36), y: clamp((hs + b.maxY) * 0.5, hs + 30, b.maxY - 34), vx: 142, vy: -134 },
          { x: clamp(rp + (width - rp) * 0.5, rp + 36, b.maxX - 34), y: clamp((hs + b.maxY) * 0.5, hs + 30, b.maxY - 34), vx: -146, vy: -128 },
        ];
      }

      // Sector 02: 3 staggered split-lane targets (left upper, right lower, center crossover)
      if (this.sector === 2 && layout && layout.leftPierX && layout.rightPierX) {
        const leftLaneX = (b.minX + layout.leftPierX) * 0.5;
        const rightLaneX = (b.maxX + layout.rightPierX) * 0.5;
        return [
          {
            x: clamp(leftLaneX, b.minX + 34, layout.leftPierX - 40),
            y: clamp(b.minY + 68, b.minY + 42, b.maxY - 42),
            vx: 118,
            vy: 158,
          },
          {
            x: clamp(rightLaneX, layout.rightPierX + 40, b.maxX - 34),
            y: clamp(b.maxY - 72, b.minY + 42, b.maxY - 42),
            vx: -124,
            vy: -152,
          },
          {
            x: cx,
            y: clamp(cy, b.minY + 48, b.maxY - 48),
            vx: 152,
            vy: -112,
          },
        ];
      }

      // Sector 01: 3-point wide staggered triangle flanking both apertures & shutters
      const offsetX = Math.min((b.maxX - b.minX) * 0.34, outerR * 1.38);
      return [
        {
          x: clamp(cx - offsetX, b.minX + 36, b.maxX - 36),
          y: clamp(cy - outerR * 0.68, b.minY + 36, b.maxY - 36),
          vx: 162,
          vy: 118,
        },
        {
          x: clamp(cx + offsetX, b.minX + 36, b.maxX - 36),
          y: clamp(cy - outerR * 0.52, b.minY + 36, b.maxY - 36),
          vx: -168,
          vy: 126,
        },
        {
          x: cx,
          y: clamp(b.maxY - 68, b.minY + 36, b.maxY - 36),
          vx: 145,
          vy: -148,
        },
      ];
    }

    _createTargets(layout, width, height) {
      const spawns = this._spawnPositions(layout, width, height);
      this.targets = [
        {
          id: "ALPHA",
          color: "cyan",
          x: spawns[0].x,
          y: spawns[0].y,
          vx: spawns[0].vx,
          vy: spawns[0].vy,
          radius: 22,
          captureRadius: 68,
          facing: 1,
          phase: 0,
          waveSpeed: 2.1,
          progress: 0,
          captured: false,
          capturingByPlayer: false,
          capturingByBeam: false,
        },
        {
          id: "BETA",
          color: "amber",
          x: spawns[1].x,
          y: spawns[1].y,
          vx: spawns[1].vx,
          vy: spawns[1].vy,
          radius: 22,
          captureRadius: 68,
          facing: -1,
          phase: Math.PI * 0.75,
          waveSpeed: 2.6,
          progress: 0,
          captured: false,
          capturingByPlayer: false,
          capturingByBeam: false,
        },
        {
          id: "GAMMA",
          color: "cyan",
          x: spawns[2].x,
          y: spawns[2].y,
          vx: spawns[2].vx,
          vy: spawns[2].vy,
          radius: 20,
          captureRadius: 64,
          facing: 1,
          phase: Math.PI * 1.4,
          waveSpeed: 3.0,
          progress: 0,
          captured: false,
          capturingByPlayer: false,
          capturingByBeam: false,
        },
      ];
      if (this.sector === 3 && spawns.length >= 4) {
        this.targets.push({
          id: "DELTA",
          color: "amber",
          x: spawns[3].x,
          y: spawns[3].y,
          vx: spawns[3].vx,
          vy: spawns[3].vy,
          radius: 20,
          captureRadius: 62,
          facing: -1,
          phase: Math.PI * 1.9,
          waveSpeed: 3.2,
          progress: 0,
          captured: false,
          capturingByPlayer: false,
          capturingByBeam: false,
        });
      }
    }

    setSector(sector) {
      this.sector = sector;
      this.timeLimit = sector === 3 ? 42 : sector === 2 ? 38 : 32;
      if (this.labelEl) {
        this.labelEl.textContent =
          sector === 3
            ? "FINAL · CAPTURE 4 TARGETS"
            : sector === 2
              ? "OBJ 02 · SPLIT-LANE (3 TARGETS)"
              : "OBJ 01 · CAPTURE 3 SILHOUETTES";
      }
    }

    resize(width, height, layout) {
      this.layout = layout || this.layout;
      this.viewW = width;
      this.viewH = height;
      const ceilingY = layout ? layout.ceilingY : 76;

      this.bounds = {
        minX: 50,
        maxX: Math.max(120, width - 50),
        minY: ceilingY + 56,
        maxY: Math.max(ceilingY + 140, height - 56),
      };

      if (this.targets.length === 0) {
        this._createTargets(this.layout, width, height);
        this.setSector(this.sector);
        this._syncHudUI();
      } else {
        for (const t of this.targets) {
          t.x = clamp(t.x, this.bounds.minX, this.bounds.maxX);
          t.y = clamp(t.y, this.bounds.minY, this.bounds.maxY);
        }
      }
    }

    reset(layout, width, height) {
      const activeLayout = layout || this.layout;
      const activeW = width || this.viewW || window.innerWidth;
      const activeH = height || this.viewH || window.innerHeight;

      this.timeRemaining = this.timeLimit;
      this.elapsed = 0;
      this.status = "active";
      this.burstParticles = [];
      this.shockRings = [];

      this._createTargets(activeLayout, activeW, activeH);
      this._syncNoticeUI();
      this._syncHudUI();
    }

    getCapturedCount() {
      let count = 0;
      for (const t of this.targets) {
        if (t.captured) count += 1;
      }
      return count;
    }

    getCombinedProgress() {
      if (this.targets.length === 0) return 0;
      let total = 0;
      for (const t of this.targets) {
        total += t.captured ? 1 : t.progress;
      }
      return total / this.targets.length;
    }

    update(dt, player, aperture, physics, shutters) {
      // Update celebratory shockwaves & particles even after objective ends
      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const p = this.burstParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-2.2 * dt);
        p.vy *= Math.exp(-2.2 * dt);
        p.life -= dt;
        if (p.life <= 0) this.burstParticles.splice(i, 1);
      }

      for (let i = this.shockRings.length - 1; i >= 0; i--) {
        const s = this.shockRings[i];
        s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 5.2);
        s.alpha -= dt * 1.15;
        if (s.alpha <= 0.01) this.shockRings.splice(i, 1);
      }

      if (this.status !== "active") {
        return;
      }

      // 1. Update countdown timer
      this.elapsed += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.status = "timeout";
        for (const t of this.targets) {
          t.capturingByPlayer = false;
          t.capturingByBeam = false;
        }
        if (window.LabAudio) window.LabAudio.playFailure();
        this._syncNoticeUI();
        this._syncHudUI();
        return;
      }

      const playerCenterX = player ? player.x : -9999;
      const playerCenterY = player ? player.y - player.bodyHeight * 0.45 : -9999;
      const b = this.bounds;

      // 2. Update each uncaptured silhouette target
      for (const t of this.targets) {
        if (t.captured) continue;
        t.phase += dt;

        // Player proximity check
        const distToPlayer = Math.hypot(t.x - playerCenterX, t.y - playerCenterY);
        t.capturingByPlayer = distToPlayer <= t.captureRadius;

        // Focused aperture light beam check (supports DualApertureSystem or single aperture)
        t.capturingByBeam = false;
        t.litByAperture = null;
        if (aperture) {
          const list = aperture.apertures ? aperture.apertures : [aperture];
          for (const ap of list) {
            if (!ap.isActive()) continue;
            const dx = t.x - ap.cx;
            const dy = t.y - ap.cy;
            const dist = Math.hypot(dx, dy);
            if (dist > 18) {
              const ang = Math.atan2(dy, dx);
              let diff = ((ang - ap.beamAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
              if (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) <= ap.getBeamHalfAngle() * 1.05) {
                const blocked = shutters ? shutters.isLineBlocked(ap.cx, ap.cy, t.x, t.y) : false;
                if (!blocked) {
                  t.capturingByBeam = true;
                  t.litByAperture = ap;
                  break;
                }
              }
            }
          }
        }

        // Smooth motion (slows down while locked in capture beam or player tether)
        const isCapturing = t.capturingByPlayer || t.capturingByBeam;
        const speedScale = isCapturing ? 0.4 : 1.0;

        t.x += t.vx * speedScale * dt;
        t.y += t.vy * speedScale * dt;
        t.vy += Math.sin(t.phase * t.waveSpeed) * 20 * dt;

        const spd = Math.hypot(t.vx, t.vy);
        const maxSpd = this.sector === 2 ? 235 : 215;
        const minSpd = 135;
        if (spd > maxSpd) {
          t.vx = (t.vx / spd) * maxSpd;
          t.vy = (t.vy / spd) * maxSpd;
        } else if (spd < minSpd && spd > 0.01) {
          t.vx = (t.vx / spd) * minSpd;
          t.vy = (t.vy / spd) * minSpd;
        }

        // Outer chamber boundary rebound
        if (t.x - t.radius < b.minX) {
          t.x = b.minX + t.radius;
          t.vx = Math.abs(t.vx);
        } else if (t.x + t.radius > b.maxX) {
          t.x = b.maxX - t.radius;
          t.vx = -Math.abs(t.vx);
        }
        if (t.y - t.radius < b.minY) {
          t.y = b.minY + t.radius;
          t.vy = Math.abs(t.vy);
        } else if (t.y + t.radius > b.maxY) {
          t.y = b.maxY - t.radius;
          t.vy = -Math.abs(t.vy);
        }

        // Rebound off angled bumper walls & split-lane divider piers
        if (physics && physics.walls) {
          for (const w of physics.walls) {
            const hit = closestPointOnSegment(t.x, t.y, w.x1, w.y1, w.x2, w.y2);
            const dx = t.x - hit.x;
            const dy = t.y - hit.y;
            const dist = Math.hypot(dx, dy);
            const minDist = t.radius + w.radius + 4;
            if (dist < minDist) {
              const nx = dist > 0.0001 ? dx / dist : w.nx;
              const ny = dist > 0.0001 ? dy / dist : w.ny;
              t.x += nx * (minDist - dist + 0.5);
              t.y += ny * (minDist - dist + 0.5);
              const vn = t.vx * nx + t.vy * ny;
              if (vn < 0) {
                t.vx -= 2 * vn * nx;
                t.vy -= 2 * vn * ny;
                w.hitFlash = Math.max(w.hitFlash, 0.55);
              }
            }
          }
        }

        if (Math.abs(t.vx) > 8) {
          t.facing = t.vx >= 0 ? 1 : -1;
        }

        // Advance or gently decay target capture progress
        let chargeRate = 0;
        if (t.capturingByPlayer) chargeRate += 0.52;
        if (t.capturingByBeam && t.litByAperture) {
          const focusBonus = 1.38 - t.litByAperture.getFocus() * 0.55;
          const affinityBonus = t.litByAperture.accent === t.color ? 1.35 : 1.0;
          chargeRate += 0.56 * focusBonus * affinityBonus;
        }

        if (chargeRate > 0) {
          t.progress = clamp(t.progress + chargeRate * dt, 0, 1);
        } else {
          t.progress = Math.max(0, t.progress - dt * 0.14);
        }

        // Individual target captured!
        if (t.progress >= 1) {
          t.captured = true;
          t.capturingByPlayer = false;
          t.capturingByBeam = false;
          if (window.LabAudio) window.LabAudio.playCapture();
          this._emitTargetCaptureBurst(t, aperture);
        }
      }

      // 3. Soft separation between active target silhouettes so they stay distinct
      const active = this.targets.filter((t) => !t.captured);
      if (active.length === 2) {
        const a = active[0];
        const c = active[1];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + c.radius + 26;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = (minDist - dist) * 0.5;
          a.x -= nx * push;
          a.y -= ny * push;
          c.x += nx * push;
          c.y += ny * push;

          const rvx = c.vx - a.vx;
          const rvy = c.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            a.vx += vn * nx;
            a.vy += vn * ny;
            c.vx -= vn * nx;
            c.vy -= vn * ny;
          }
        }
      }

      // 4. Check full objective completion (both silhouettes captured!)
      if (this.targets.length > 0 && this.getCapturedCount() === this.targets.length) {
        this.status = "success";
        if (window.LabAudio) window.LabAudio.playVictory();
        if (aperture) {
          aperture.pulse(1.3);
          aperture.spawnShockwave("cyan", 3.5);
          aperture.spawnShockwave("amber", 2.8);
        }
        this._syncNoticeUI();
      }

      this._syncHudUI();
    }

    _emitTargetCaptureBurst(target, aperture) {
      this.shockRings.push({
        x: target.x,
        y: target.y,
        radius: 16,
        maxRadius: 200,
        alpha: 0.96,
        color: target.color,
      });

      const count = 30;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 85 + Math.random() * 215;
        this.burstParticles.push({
          x: target.x,
          y: target.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          r: 1.5 + Math.random() * 2.4,
          life: 0.6 + Math.random() * 0.5,
          maxLife: 1.1,
          color: i % 3 === 0 ? (target.color === "cyan" ? "amber" : "cyan") : target.color,
        });
      }

      if (aperture) {
        aperture.pulse(0.85);
        aperture.spawnShockwave(target.color, 2.4);
      }
    }

    _syncHudUI() {
      if (this.timerEl) {
        this.timerEl.textContent = `${this.timeRemaining.toFixed(1)}s`;
        this.timerEl.classList.toggle("is-warn", this.timeRemaining <= 15 && this.timeRemaining > 8);
        this.timerEl.classList.toggle("is-urgent", this.timeRemaining <= 8 && this.status === "active");
      }

      const captured = this.getCapturedCount();
      const total = this.targets.length || 2;
      const pct = Math.round(this.getCombinedProgress() * 100);

      if (this.fillEl) {
        this.fillEl.style.width = `${pct}%`;
      }
      if (this.pctEl) {
        this.pctEl.textContent = `${captured}/${total} · ${pct}%`;
      }

      const anyCapturing = this.targets.some(
        (t) => !t.captured && (t.capturingByPlayer || t.capturingByBeam)
      );
      if (this.hudEl) {
        this.hudEl.classList.toggle("is-capturing", anyCapturing);
        this.hudEl.classList.toggle("is-complete", this.status === "success");
      }
    }

    _syncNoticeUI() {
      if (!this.noticeEl) return;
      const visible = this.status !== "active";
      this.noticeEl.classList.toggle("is-visible", visible);
      this.noticeEl.classList.toggle("is-success", this.status === "success");
      this.noticeEl.classList.toggle("is-timeout", this.status === "timeout");

      const code = this.sector === 2 ? "02" : "01";
      const captured = this.getCapturedCount();
      const total = this.targets.length || 3;
      const ratioLeft = this.timeLimit > 0 ? this.timeRemaining / this.timeLimit : 0;
      const rank =
        this.status !== "success"
          ? "FAILED"
          : ratioLeft >= 0.45
            ? "S"
            : ratioLeft >= 0.25
              ? "A"
              : ratioLeft >= 0.1
                ? "B"
                : "C";

      const mult = this.sector === 3 ? 1.5 : this.sector === 2 ? 1.25 : 1.0;
      const score = Math.round(
        (captured * 500 + (this.status === "success" ? this.timeRemaining * 50 : 0)) * mult
      );
      const bestKey = `filament_best_s${this.sector}`;
      let prevBest = this.bestScores[this.sector] || 0;
      try {
        prevBest = Math.max(prevBest, parseInt(localStorage.getItem(bestKey) || "0", 10) || 0);
        if (score > prevBest) {
          prevBest = score;
          localStorage.setItem(bestKey, String(prevBest));
        }
      } catch (_) {}
      this.bestScores[this.sector] = prevBest;

      if (this.scoreEl) {
        this.scoreEl.textContent = `SCORE ${score} · BEST ${prevBest}`;
      }

      if (this.checklistEl) {
        this.checklistEl.innerHTML = this.targets
          .map(
            (t) =>
              `<span class="check-pill${t.captured ? " is-ok" : ""}">${
                t.captured ? "✓" : "✕"
              } ${t.id}</span>`
          )
          .join("");
      }

      if (this.nextBtnEl) {
        const showNext = this.status === "success" && this.sector < 3;
        this.nextBtnEl.classList.toggle("is-hidden", !showNext);
        if (showNext) {
          this.nextBtnEl.textContent = this.sector === 1 ? "SECTOR 02" : "SECTOR 03";
        }
      }

      if (this.status === "success") {
        if (this.noticeTitleEl) this.noticeTitleEl.textContent = `LEVEL COMPLETE · RANK ${rank}`;
        if (this.noticeSubEl) this.noticeSubEl.textContent = `SECTOR ${code} VERIFIED (${captured}/${total})`;
        if (this.noticeStatsEl) {
          this.noticeStatsEl.textContent = `TIME ${this.elapsed.toFixed(1)}s · ${this.timeRemaining.toFixed(1)}s LEFT`;
        }
        if (this.retryBtnEl) this.retryBtnEl.textContent = "REPLAY";
      } else if (this.status === "timeout") {
        if (this.noticeTitleEl) this.noticeTitleEl.textContent = "LEVEL INCOMPLETE";
        if (this.noticeSubEl) this.noticeSubEl.textContent = `SECTOR ${code} · TIMER EXPIRED`;
        if (this.noticeStatsEl) {
          this.noticeStatsEl.textContent = `CAPTURED ${captured}/${total} (${Math.round(this.getCombinedProgress() * 100)}%)`;
        }
        if (this.retryBtnEl) this.retryBtnEl.textContent = "RETRY";
      }
    }

    render(ctx, player, aperture) {
      // Expanding capture shock rings
      if (this.shockRings.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const s of this.shockRings) {
          ctx.strokeStyle =
            s.color === "amber"
              ? `rgba(255, 206, 110, ${s.alpha})`
              : `rgba(128, 246, 255, ${s.alpha})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Celebratory capture sparks
      if (this.burstParticles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const p of this.burstParticles) {
          const a = clamp(p.life / p.maxLife, 0, 1);
          ctx.fillStyle =
            p.color === "amber"
              ? `rgba(255, 214, 128, ${a})`
              : `rgba(128, 246, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Render each uncaptured target silhouette
      for (const t of this.targets) {
        if (!t.captured) {
          this._renderTarget(ctx, t, player, aperture);
        }
      }
    }

    _renderTarget(ctx, t, player, aperture) {
      const isAmber = t.color === "amber";
      const pulse = 0.8 + Math.sin(t.phase * 4.5) * 0.2;
      const isCapturing = t.capturingByPlayer || t.capturingByBeam;

      // Capture tethers from player / active aperture beam
      if (t.capturingByPlayer && player) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = isAmber
          ? "rgba(255, 212, 124, 0.76)"
          : "rgba(124, 242, 252, 0.76)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -t.phase * 58;
        ctx.beginPath();
        ctx.moveTo(player.x, player.y - player.bodyHeight * 0.45);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.restore();
      }

      if (t.capturingByBeam && t.litByAperture) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = isAmber
          ? "rgba(255, 224, 148, 0.68)"
          : "rgba(148, 244, 252, 0.62)";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -t.phase * 64;
        ctx.beginPath();
        ctx.moveTo(t.litByAperture.cx, t.litByAperture.cy);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(t.x, t.y);

      // Ambient glow halo
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloR = 52 + (isCapturing ? 18 : 0);
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, haloR);
      if (isAmber) {
        halo.addColorStop(0, isCapturing ? "rgba(255, 236, 178, 0.45)" : `rgba(255, 184, 78, ${0.26 * pulse})`);
        halo.addColorStop(0.5, isCapturing ? "rgba(255, 148, 38, 0.22)" : `rgba(255, 118, 24, ${0.1 * pulse})`);
        halo.addColorStop(1, "rgba(255, 100, 16, 0)");
      } else {
        halo.addColorStop(0, isCapturing ? "rgba(186, 252, 255, 0.45)" : `rgba(110, 234, 244, ${0.24 * pulse})`);
        halo.addColorStop(0.5, isCapturing ? "rgba(99, 226, 232, 0.22)" : `rgba(72, 180, 210, ${0.1 * pulse})`);
        halo.addColorStop(1, "rgba(72, 180, 210, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Rotating dashed target reticle
      ctx.save();
      ctx.rotate(t.phase * (isCapturing ? 1.85 : isAmber ? -0.75 : 0.72));
      ctx.strokeStyle = isCapturing
        ? "#fff0c4"
        : isAmber
          ? `rgba(255, 190, 92, ${0.5 * pulse})`
          : `rgba(110, 234, 244, ${0.48 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 33, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Circular capture gauge ring
      if (t.progress > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = isAmber ? "#ffd884" : "#9bf8ff";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t.progress);
        ctx.stroke();
        ctx.restore();
      }

      // Stylized holographic phantom target silhouette
      ctx.save();
      ctx.scale(t.facing, 1);
      ctx.shadowColor = isCapturing ? "#ffffff" : isAmber ? "#ffae48" : "#63e2e8";
      ctx.shadowBlur = isCapturing ? 18 : 12;

      const bob = Math.sin(t.phase * 3.8) * 2.5;
      ctx.translate(0, bob);

      ctx.fillStyle = isCapturing
        ? isAmber
          ? "rgba(255, 238, 196, 0.54)"
          : "rgba(210, 252, 255, 0.52)"
        : isAmber
          ? `rgba(255, 174, 72, ${0.28 * pulse})`
          : `rgba(99, 226, 232, ${0.26 * pulse})`;
      ctx.strokeStyle = isCapturing ? "#ffffff" : isAmber ? "#ffd284" : "#8cf5fb";
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.quadraticCurveTo(0, -10, 8, -5);
      ctx.lineTo(10, 14);
      ctx.quadraticCurveTo(0, 20, -11, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0.5, -15, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(1.5, -16.5, 5, 2.2);
      ctx.restore();

      // Label underneath target
      ctx.fillStyle = isCapturing
        ? "#fff2cc"
        : isAmber
          ? "rgba(255, 204, 122, 0.84)"
          : "rgba(162, 240, 248, 0.82)";
      ctx.font = "600 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(isCapturing ? `LOCK ${t.id}` : t.id, 0, 43);

      ctx.restore();
    }
  }

  window.CaptureObjective = CaptureObjective;
})();
