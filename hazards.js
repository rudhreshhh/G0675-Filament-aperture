"use strict";

/**
 * Overheating Glass Anode Environmental Hazards
 * - Cycles through COOL -> WARNING -> OVERHEAT -> COOL states.
 * - WARNING: pulsing dashed amber/red ring, crackling heat sparks, and label.
 * - OVERHEAT: radiant red-orange thermal blast zone that repels the player
 *   silhouette and orbs while triggering a subtle screen-edge warning pulse.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  class AnodeHazards {
    constructor() {
      this.anodes = [];
      this.sparks = [];
      this.warningEl = document.getElementById("hazardWarning");
      this.screenFlash = 0;
      this.sector = 1;
    }

    resize(width, height, layout, sector = 1) {
      this.sector = sector;
      const cx = layout ? layout.cx : width * 0.5;
      const cy = layout ? layout.cy : height * 0.45;
      const ceilingY = layout ? layout.ceilingY : 76;
      const floorY = layout ? layout.floorY : height * 0.8;
      const spanH = Math.max(220, floorY - ceilingY);

      if (sector === 3 && layout && layout.leftPierX && layout.rightPierX) {
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        this.anodes = [
          this._makeAnode(lp * 0.48, ceilingY + spanH * 0.24, 0, "A-01"),
          this._makeAnode(rp + (width - rp) * 0.52, ceilingY + spanH * 0.24, 1.5, "A-02"),
          this._makeAnode(lp * 0.48, floorY - spanH * 0.22, 3.0, "A-03"),
          this._makeAnode(rp + (width - rp) * 0.52, floorY - spanH * 0.22, 4.5, "A-04"),
        ];
      } else if (sector === 2 && layout && layout.leftPierX && layout.rightPierX) {
        const lp = layout.leftPierX;
        const rp = layout.rightPierX;
        this.anodes = [
          this._makeAnode(lp * 0.52, ceilingY + spanH * 0.24, 0, "A-01"),
          this._makeAnode(rp + (width - rp) * 0.48, floorY - spanH * 0.22, 2.2, "A-02"),
          this._makeAnode(cx - Math.min(110, width * 0.09), cy + spanH * 0.22, 4.4, "A-03"),
          this._makeAnode(cx + Math.min(110, width * 0.09), cy - spanH * 0.22, 6.6, "A-04"),
        ];
      } else {
        this.anodes = [
          this._makeAnode(cx, ceilingY + spanH * 0.22, 0, "A-01"),
          this._makeAnode(cx - Math.min(240, width * 0.2), floorY - spanH * 0.2, 2.8, "A-02"),
          this._makeAnode(cx + Math.min(240, width * 0.2), floorY - spanH * 0.2, 5.6, "A-03"),
        ];
      }
    }

    _makeAnode(x, y, phaseOffset, label) {
      return {
        x,
        y,
        label,
        radius: 18,
        hazardRadius: 68,
        timer: phaseOffset,
        cycleLength: 6.2, // 0..3.1 COOL, 3.1..4.3 WARNING, 4.3..6.2 OVERHEAT
        state: "cool", // "cool" | "warning" | "overheat"
        heat: 0,
        hitCooldown: 0,
      };
    }

    update(dt, player, physics, stageProgress = 0) {
      let anyWarning = false;
      let anyOverheat = false;

      // Progressive heat acceleration: ramps up across sectors AND as the stage timer runs down
      const sectorMult = this.sector === 3 ? 1.42 : this.sector === 2 ? 1.2 : 1.0;
      const heatRate = sectorMult * (1 + clamp(stageProgress, 0, 1) * 0.55);

      const px = player ? player.x : -9999;
      const py = player ? player.y - player.bodyHeight * 0.45 : -9999;

      for (const a of this.anodes) {
        a.timer = (a.timer + dt * heatRate) % a.cycleLength;
        a.hitCooldown = Math.max(0, a.hitCooldown - dt);

        if (a.timer < 3.1) {
          a.state = "cool";
          a.heat = Math.max(0, a.heat - dt * 1.6);
        } else if (a.timer < 4.3) {
          a.state = "warning";
          a.heat = clamp((a.timer - 3.1) / 1.2, 0.2, 0.85);
          anyWarning = true;
          if (Math.random() < dt * 6) {
            this._emitSpark(a.x, a.y, "#ffb84e");
          }
        } else {
          a.state = "overheat";
          a.heat = 1;
          anyOverheat = true;
          if (Math.random() < dt * 14) {
            this._emitSpark(a.x, a.y, "#ff5b3b");
          }

          // Repel player silhouette if entering an active overheating anode zone
          if (player && a.hitCooldown <= 0) {
            const dx = px - a.x;
            const dy = py - a.y;
            const dist = Math.hypot(dx, dy);
            if (dist < a.hazardRadius + player.radius * 0.5) {
              const nx = dist > 0.01 ? dx / dist : 0;
              const ny = dist > 0.01 ? dy / dist : -1;
              player.vx += nx * 420;
              player.vy += ny * 420;
              a.hitCooldown = 0.45;
              this.screenFlash = 0.7;
              for (let i = 0; i < 10; i++) {
                this._emitSpark(px, py, "#ff7a48");
              }
            }
          }

          // Gently push rebounding orbs outward with thermal blast
          if (physics && physics.orbs) {
            for (const orb of physics.orbs) {
              const dx = orb.x - a.x;
              const dy = orb.y - a.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 4 && dist < a.hazardRadius) {
                const nx = dx / dist;
                const ny = dy / dist;
                orb.vx += nx * 240 * dt;
                orb.vy += ny * 240 * dt;
                orb.flash = Math.max(orb.flash, 0.6);
              }
            }
          }
        }
      }

      // Decay screen flash
      this.screenFlash = Math.max(0, this.screenFlash - dt * 2.4);

      // Update sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) this.sparks.splice(i, 1);
      }

      // Sync visual warning banner
      if (this.warningEl) {
        this.warningEl.classList.toggle("is-visible", anyWarning || anyOverheat);
        this.warningEl.classList.toggle("is-critical", anyOverheat);
        this.warningEl.textContent = anyOverheat
          ? "⚠ ANODE OVERHEAT ACTIVE"
          : "⚠ ANODE OVERHEATING";
      }
    }

    _emitSpark(x, y, color) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 16,
        r: 1.2 + Math.random() * 1.8,
        life: 0.25 + Math.random() * 0.3,
        maxLife: 0.55,
        color,
      });
    }

    render(ctx, elapsed) {
      for (const a of this.anodes) {
        const isWarn = a.state === "warning";
        const isHot = a.state === "overheat";
        const pulse = 0.6 + 0.4 * Math.sin(elapsed * (isHot ? 14 : 8));

        ctx.save();
        ctx.translate(a.x, a.y);

        // Hazard zone halo / thermal blast ring
        if (isWarn || isHot) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(0, 0, 6, 0, 0, a.hazardRadius);
          if (isHot) {
            g.addColorStop(0, `rgba(255, 92, 42, ${0.42 * pulse})`);
            g.addColorStop(0.55, `rgba(255, 52, 24, ${0.18 * pulse})`);
            g.addColorStop(1, "rgba(255, 40, 10, 0)");
          } else {
            g.addColorStop(0, `rgba(255, 178, 68, ${0.22 * pulse})`);
            g.addColorStop(1, "rgba(255, 120, 20, 0)");
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, a.hazardRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Pulsing dashed warning perimeter ring
          ctx.save();
          ctx.strokeStyle = isHot
            ? `rgba(255, 86, 52, ${0.78 * pulse})`
            : `rgba(255, 196, 84, ${0.58 * pulse})`;
          ctx.lineWidth = isHot ? 2 : 1.4;
          ctx.setLineDash([7, 7]);
          ctx.lineDashOffset = -elapsed * (isHot ? 44 : 22);
          ctx.beginPath();
          ctx.arc(0, 0, a.hazardRadius * (isHot ? 0.96 : 0.84), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Glass anode tube body
        ctx.fillStyle = isHot
          ? "#3b0c06"
          : isWarn
            ? "#2d1a08"
            : "#101722";
        ctx.beginPath();
        ctx.arc(0, 0, a.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isHot
          ? "#ff6f48"
          : isWarn
            ? "#ffc468"
            : "rgba(150, 180, 210, 0.35)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Inner glowing tungsten anode core
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const coreColor = isHot
          ? "#ff683b"
          : isWarn
            ? "#ffbe55"
            : "rgba(120, 165, 200, 0.25)";
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(0, 0, 5 + a.heat * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Steel mounting end caps
        ctx.fillStyle = "#263140";
        ctx.fillRect(-10, -a.radius - 3, 20, 5);
        ctx.fillRect(-10, a.radius - 2, 20, 5);

        // Diegetic label
        ctx.font = "700 8.5px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = isHot
          ? "#ff8466"
          : isWarn
            ? "#ffd27a"
            : "rgba(180, 198, 216, 0.48)";
        ctx.fillText(isHot ? "! OVERHEAT !" : isWarn ? "WARNING" : a.label, 0, a.radius + 7);

        ctx.restore();
      }

      // Render thermal sparks
      if (this.sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const s of this.sparks) {
          const alpha = clamp(s.life / s.maxLife, 0, 1);
          ctx.fillStyle = s.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Subtle red edge flash on player hit
      if (this.screenFlash > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 62, 32, ${this.screenFlash * 0.16})`;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }
    }
  }

  window.AnodeHazards = AnodeHazards;
})();
