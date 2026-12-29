"use strict";

/**
 * First Silhouette Capture Objective
 * - Spawns an elusive glowing holographic target silhouette that glides and
 *   rebounds off the chamber's angled bumper walls.
 * - Capture progress fills when the player intercepts it closely OR illuminates
 *   it with the active focused tungsten aperture beam (fastest when combined!).
 * - Includes a live countdown timer (45s), completion celebration burst,
 *   sleek success/timeout notification card, and quick replay support (R).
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

      // Target silhouette state
      this.target = {
        x: 640,
        y: 260,
        vx: 145,
        vy: 95,
        radius: 24,
        captureRadius: 72,
        facing: -1,
        phase: 0,
      };

      this.progress = 0; // 0..1
      this.capturingByPlayer = false;
      this.capturingByBeam = false;
      this.bounds = { minX: 40, maxX: 1240, minY: 110, maxY: 660 };
      this.burstParticles = [];
      this.shockRing = null;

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
      this.retryBtnEl = document.getElementById("objectiveRetryBtn");
      this.nextBtnEl = document.getElementById("objectiveNextBtn");
      this.sector = 1;
      this.onNextSector = options.onNextSector || null;

      if (this.retryBtnEl) {
        this.retryBtnEl.addEventListener("click", (event) => {
          event.stopPropagation();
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

    resize(width, height, layout) {
      this.layout = layout || this.layout;
      this.viewW = width;
      this.viewH = height;
      const ceilingY = layout ? layout.ceilingY : 76;
      const cx = layout ? layout.cx : width * 0.5;
      const cy = layout ? layout.cy : height * 0.45;
      const outerR = layout ? layout.apertureOuterR : Math.min(width, height) * 0.22;

      this.bounds = {
        minX: 52,
        maxX: Math.max(120, width - 52),
        minY: ceilingY + 56,
        maxY: Math.max(ceilingY + 140, height - 56),
      };

      if (this.elapsed === 0 && this.status === "active") {
        this.target.x = clamp(cx + outerR * 0.85, this.bounds.minX + 30, this.bounds.maxX - 30);
        this.target.y = clamp(cy - outerR * 0.58, this.bounds.minY + 30, this.bounds.maxY - 30);
      } else {
        this.target.x = clamp(this.target.x, this.bounds.minX, this.bounds.maxX);
        this.target.y = clamp(this.target.y, this.bounds.minY, this.bounds.maxY);
      }
    }

    reset(layout, width, height) {
      const activeLayout = layout || this.layout;
      const activeW = width || this.viewW || window.innerWidth;
      const activeH = height || this.viewH || window.innerHeight;

      this.timeRemaining = this.timeLimit;
      this.elapsed = 0;
      this.progress = 0;
      this.status = "active";
      this.capturingByPlayer = false;
      this.capturingByBeam = false;
      this.burstParticles = [];
      this.shockRing = null;

      const cx = activeLayout ? activeLayout.cx : activeW * 0.5;
      const cy = activeLayout ? activeLayout.cy : activeH * 0.45;
      const outerR = activeLayout ? activeLayout.apertureOuterR : 180;
      const side = Math.random() > 0.5 ? 1 : -1;

      this.target.x = clamp(cx + side * outerR * 0.88, this.bounds.minX + 30, this.bounds.maxX - 30);
      this.target.y = clamp(cy - outerR * 0.52, this.bounds.minY + 30, this.bounds.maxY - 30);
      this.target.vx = -side * (135 + Math.random() * 45);
      this.target.vy = 85 + Math.random() * 45;

      this._syncNoticeUI();
      this._syncHudUI();
    }

    update(dt, player, aperture, physics) {
      this.target.phase += dt;

      // Update victory burst particles & expanding shockwave ring even after completion
      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const p = this.burstParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-2.2 * dt);
        p.vy *= Math.exp(-2.2 * dt);
        p.life -= dt;
        if (p.life <= 0) this.burstParticles.splice(i, 1);
      }
      if (this.shockRing) {
        this.shockRing.radius += (this.shockRing.maxRadius - this.shockRing.radius) * Math.min(1, dt * 5.2);
        this.shockRing.alpha -= dt * 1.15;
        if (this.shockRing.alpha <= 0.01) this.shockRing = null;
      }

      if (this.status !== "active") {
        return;
      }

      // 1. Update countdown timer
      this.elapsed += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.status = "timeout";
        this.capturingByPlayer = false;
        this.capturingByBeam = false;
        this._syncNoticeUI();
        this._syncHudUI();
        return;
      }

      // 2. Determine if player OR focused aperture beam is capturing the target silhouette
      const playerCenterX = player ? player.x : -9999;
      const playerCenterY = player ? player.y - player.bodyHeight * 0.45 : -9999;
      const distToPlayer = Math.hypot(this.target.x - playerCenterX, this.target.y - playerCenterY);
      this.capturingByPlayer = distToPlayer <= this.target.captureRadius;

      this.capturingByBeam = false;
      if (aperture && aperture.isActive()) {
        const dx = this.target.x - aperture.cx;
        const dy = this.target.y - aperture.cy;
        const dist = Math.hypot(dx, dy);
        if (dist > 18) {
          const ang = Math.atan2(dy, dx);
          let diff = ((ang - aperture.beamAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= aperture.getBeamHalfAngle() * 1.05) {
            this.capturingByBeam = true;
          }
        }
      }

      // 3. Move target silhouette smoothly (slows down while locked in capture beam/tether!)
      const isCapturing = this.capturingByPlayer || this.capturingByBeam;
      const speedScale = isCapturing ? 0.42 : 1.0;
      const t = this.target;
      const b = this.bounds;

      t.x += t.vx * speedScale * dt;
      t.y += t.vy * speedScale * dt;

      // Subtle sinusoidal float nudge so motion feels organic
      t.vy += Math.sin(t.phase * 1.7) * 18 * dt;
      const spd = Math.hypot(t.vx, t.vy);
      const maxSpd = 185;
      const minSpd = 108;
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

      // Rebound cleanly off angled bumper walls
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

      // 4. Advance or gently decay capture progress
      let chargeRate = 0;
      if (this.capturingByPlayer) chargeRate += 0.48; // ~2.1s standalone
      if (this.capturingByBeam) {
        const focusBonus = aperture ? 1.35 - aperture.getFocus() * 0.55 : 1;
        chargeRate += 0.52 * focusBonus; // ~1.5s tight beam
      }

      if (chargeRate > 0) {
        this.progress = clamp(this.progress + chargeRate * dt, 0, 1);
      } else {
        this.progress = Math.max(0, this.progress - dt * 0.09);
      }

      // 5. Objective complete!
      if (this.progress >= 1) {
        this.status = "success";
        this.capturingByPlayer = false;
        this.capturingByBeam = false;
        this._triggerCaptureCelebration(aperture);
        this._syncNoticeUI();
      }

      this._syncHudUI();
    }

    _triggerCaptureCelebration(aperture) {
      const { x, y } = this.target;
      this.shockRing = {
        x,
        y,
        radius: 16,
        maxRadius: 210,
        alpha: 0.96,
      };

      for (let i = 0; i < 42; i++) {
        const a = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.2;
        const speed = 90 + Math.random() * 240;
        this.burstParticles.push({
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          r: 1.5 + Math.random() * 2.5,
          life: 0.65 + Math.random() * 0.55,
          maxLife: 1.2,
          color: i % 2 === 0 ? "cyan" : "amber",
        });
      }

      if (aperture) {
        aperture.pulse(1.2);
        aperture.spawnShockwave("cyan", 3.2);
      }
    }

    _syncHudUI() {
      if (this.timerEl) {
        this.timerEl.textContent = `${this.timeRemaining.toFixed(1)}s`;
        this.timerEl.classList.toggle("is-warn", this.timeRemaining <= 15 && this.timeRemaining > 8);
        this.timerEl.classList.toggle("is-urgent", this.timeRemaining <= 8 && this.status === "active");
      }
      const pct = Math.round(this.progress * 100);
      if (this.fillEl) {
        this.fillEl.style.width = `${pct}%`;
      }
      if (this.pctEl) {
        this.pctEl.textContent = `${pct}%`;
      }
      if (this.hudEl) {
        this.hudEl.classList.toggle("is-capturing", this.capturingByPlayer || this.capturingByBeam);
        this.hudEl.classList.toggle("is-complete", this.status === "success");
      }
    }

    setSector(sector) {
      this.sector = sector;
      this.timeLimit = sector === 2 ? 50 : 45;
      if (this.labelEl) {
        this.labelEl.textContent =
          sector === 2
            ? "OBJ 02 · SPLIT-LANE CAPTURE"
            : "OBJ 01 · CAPTURE SILHOUETTE";
      }
    }

    _syncNoticeUI() {
      if (!this.noticeEl) return;
      const visible = this.status !== "active";
      this.noticeEl.classList.toggle("is-visible", visible);
      this.noticeEl.classList.toggle("is-success", this.status === "success");
      this.noticeEl.classList.toggle("is-timeout", this.status === "timeout");

      const code = this.sector === 2 ? "02" : "01";
      if (this.nextBtnEl) {
        const showNext = this.status === "success" && this.sector === 1;
        this.nextBtnEl.classList.toggle("is-hidden", !showNext);
      }

      if (this.status === "success") {
        if (this.noticeTitleEl) this.noticeTitleEl.textContent = "SILHOUETTE CAPTURED";
        if (this.noticeSubEl) this.noticeSubEl.textContent = `OBJECTIVE ${code} COMPLETE`;
        if (this.noticeStatsEl) {
          this.noticeStatsEl.textContent = `TIME ${this.elapsed.toFixed(1)}s · ${this.timeRemaining.toFixed(1)}s LEFT`;
        }
        if (this.retryBtnEl) this.retryBtnEl.textContent = "REPLAY";
      } else if (this.status === "timeout") {
        if (this.noticeTitleEl) this.noticeTitleEl.textContent = "SIGNAL LOST";
        if (this.noticeSubEl) this.noticeSubEl.textContent = "TIMER EXPIRED";
        if (this.noticeStatsEl) {
          this.noticeStatsEl.textContent = `CAPTURE ${Math.round(this.progress * 100)}%`;
        }
        if (this.retryBtnEl) this.retryBtnEl.textContent = "RETRY";
      }
    }

    render(ctx, player, aperture) {
      // Draw expanding capture shock ring & celebratory sparks
      if (this.shockRing) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(128, 246, 255, ${this.shockRing.alpha})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(this.shockRing.x, this.shockRing.y, this.shockRing.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (this.burstParticles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const p of this.burstParticles) {
          const a = clamp(p.life / p.maxLife, 0, 1);
          ctx.fillStyle =
            p.color === "cyan"
              ? `rgba(128, 246, 255, ${a})`
              : `rgba(255, 214, 128, ${a})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (this.status === "success") {
        return;
      }

      const t = this.target;
      const pulse = 0.8 + Math.sin(t.phase * 4.5) * 0.2;
      const isCapturing = this.capturingByPlayer || this.capturingByBeam;

      // 1. Capture energy tether arcs from player / active aperture beam
      if (this.capturingByPlayer && player) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(124, 242, 252, 0.72)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -t.phase * 58;
        ctx.beginPath();
        ctx.moveTo(player.x, player.y - player.bodyHeight * 0.45);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.restore();
      }

      if (this.capturingByBeam && aperture) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(255, 216, 132, 0.62)";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -t.phase * 64;
        ctx.beginPath();
        ctx.moveTo(aperture.cx, aperture.cy);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(t.x, t.y);

      // 2. Outer ambient glow halo around holographic target silhouette
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloR = 54 + (isCapturing ? 18 : 0);
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, haloR);
      if (isCapturing) {
        halo.addColorStop(0, "rgba(182, 252, 255, 0.42)");
        halo.addColorStop(0.45, "rgba(99, 226, 232, 0.22)");
        halo.addColorStop(1, "rgba(99, 226, 232, 0)");
      } else {
        halo.addColorStop(0, `rgba(110, 234, 244, ${0.24 * pulse})`);
        halo.addColorStop(0.55, `rgba(72, 180, 210, ${0.1 * pulse})`);
        halo.addColorStop(1, "rgba(72, 180, 210, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Rotating dashed target-lock reticle ring
      ctx.save();
      ctx.rotate(t.phase * (isCapturing ? 1.8 : 0.7));
      ctx.strokeStyle = isCapturing
        ? "rgba(255, 220, 142, 0.85)"
        : `rgba(110, 234, 244, ${0.46 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 4. Circular capture progress gauge ring
      if (this.progress > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(155, 248, 255, 0.96)";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, 39, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.progress);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Stylized holographic phantom target silhouette
      ctx.save();
      ctx.scale(t.facing, 1);
      ctx.shadowColor = isCapturing ? "#ffffff" : "#63e2e8";
      ctx.shadowBlur = isCapturing ? 18 : 12;

      const bob = Math.sin(t.phase * 3.8) * 2.5;
      ctx.translate(0, bob);

      // Tapered translucent silhouette body
      ctx.fillStyle = isCapturing
        ? "rgba(210, 252, 255, 0.52)"
        : `rgba(99, 226, 232, ${0.26 * pulse})`;
      ctx.strokeStyle = isCapturing ? "#ffffff" : "#8cf5fb";
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.quadraticCurveTo(0, -10, 8, -5);
      ctx.lineTo(10, 14);
      ctx.quadraticCurveTo(0, 20, -11, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Head silhouette
      ctx.beginPath();
      ctx.arc(0.5, -15, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing visor slit
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(1.5, -16.5, 5, 2.2);

      ctx.restore();

      // Small floating label underneath target
      ctx.fillStyle = isCapturing ? "#ffe29a" : "rgba(162, 240, 248, 0.78)";
      ctx.font = "600 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(isCapturing ? "LOCKING..." : "TARGET", 0, 44);

      ctx.restore();
    }
  }

  window.CaptureObjective = CaptureObjective;
})();
