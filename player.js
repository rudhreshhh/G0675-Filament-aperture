"use strict";

/**
 * Controllable Glowing Silhouette Player Character
 * - Smooth acceleration, damping, diagonal normalization, and optional dash burst.
 * - Supports WASD / Arrow Keys, Shift / Space dash, and hold-to-follow pointer/touch.
 * - Renders an obsidian silhouette with glowing tungsten-amber rim light,
 *   reactive visor gaze, articulated stride/lean, flowing cloak trail,
 *   afterimages, and ambient light cast onto the laboratory chamber.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  class Player {
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;

      // Visual & physical dimensions
      this.radius = 22;
      this.bodyHeight = 64;

      // Smooth movement tuning
      this.maxSpeed = 340;
      this.accel = 2400;
      this.drag = 9.5;

      // Dash tuning
      this.dashSpeed = 760;
      this.dashDuration = 0.16;
      this.dashCooldown = 0.65;
      this.dashTimer = 0;
      this.dashCooldownTimer = 0;
      this.dashDirX = 1;
      this.dashDirY = 0;
      this.dashQueued = false;

      // Animation state
      this.facing = 1; // 1 = right, -1 = left
      this.facingScale = 1;
      this.lean = 0;
      this.stridePhase = 0;
      this.idlePhase = 0;
      this.speedNorm = 0;
      this.glowPulse = 0;

      // Dynamic cloak / scarf ribbon points (in world space)
      this.cloak = Array.from({ length: 6 }, () => ({ x, y }));

      // Motion afterimages & ambient motes
      this.afterimages = [];
      this.afterimageTimer = 0;
      this.sparks = [];
      this.sparkTimer = 0;
    }

    setPosition(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      const anchorX = x - this.facingScale * 5;
      const anchorY = y - this.bodyHeight * 0.62;
      for (let i = 0; i < this.cloak.length; i++) {
        this.cloak[i].x = anchorX - this.facingScale * i * 4;
        this.cloak[i].y = anchorY + i * 6.5;
      }
    }

    triggerDash() {
      if (this.dashCooldownTimer <= 0 && this.dashTimer <= 0) {
        this.dashQueued = true;
      }
    }

    update(dt, input, bounds) {
      this.idlePhase += dt;
      this.glowPulse = 0.88 + Math.sin(this.idlePhase * 3.1) * 0.12;

      // 1. Gather movement vector (analog magnitude supported for touch joystick)
      let ix = 0;
      let iy = 0;

      if (typeof input.moveX === "number" && typeof input.moveY === "number") {
        ix = input.moveX;
        iy = input.moveY;
        const mag = Math.hypot(ix, iy);
        if (mag > 1) {
          ix /= mag;
          iy /= mag;
        }
      } else {
        if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) ix -= 1;
        if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) ix += 1;
        if (input.keys.has("KeyW") || input.keys.has("ArrowUp")) iy -= 1;
        if (input.keys.has("KeyS") || input.keys.has("ArrowDown")) iy += 1;

        if (ix === 0 && iy === 0 && input.pointer.down) {
          const dx = input.pointer.x - this.x;
          const dy = input.pointer.y - (this.y - this.bodyHeight * 0.45);
          const dist = Math.hypot(dx, dy);
          if (dist > 14) {
            ix = dx / dist;
            iy = dy / dist;
          }
        } else {
          const mag = Math.hypot(ix, iy);
          if (mag > 0) {
            ix /= mag;
            iy /= mag;
          }
        }
      }

      // 2. Cooldown & dash trigger
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
      if (this.dashQueued) {
        this.dashQueued = false;
        const mag = Math.hypot(ix, iy);
        if (mag > 0.05) {
          this.dashDirX = ix / mag;
          this.dashDirY = iy / mag;
        } else {
          this.dashDirX = this.facing;
          this.dashDirY = 0;
        }
        this.dashTimer = this.dashDuration;
        this.dashCooldownTimer = this.dashCooldown;
        this.vx = this.dashDirX * this.dashSpeed;
        this.vy = this.dashDirY * this.dashSpeed;
        this._emitBurst(10, true);
      }

      // 3. Smooth velocity integration
      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.vx = this.dashDirX * this.dashSpeed;
        this.vy = this.dashDirY * this.dashSpeed;
      } else {
        if (ix !== 0 || iy !== 0) {
          this.vx += ix * this.accel * dt;
          this.vy += iy * this.accel * dt;
          const speed = Math.hypot(this.vx, this.vy);
          if (speed > this.maxSpeed) {
            const scale = this.maxSpeed / speed;
            this.vx *= scale;
            this.vy *= scale;
          }
        } else {
          // Exponential damping for velvety stop
          const damp = Math.exp(-this.drag * dt);
          this.vx *= damp;
          this.vy *= damp;
          if (Math.hypot(this.vx, this.vy) < 4) {
            this.vx = 0;
            this.vy = 0;
          }
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // 4. Keep silhouette cleanly within chamber bounds
      const minX = bounds.minX;
      const maxX = bounds.maxX;
      const minY = bounds.minY;
      const maxY = bounds.maxY;

      if (this.x < minX) {
        this.x = minX;
        if (this.vx < 0) this.vx *= -0.15;
      } else if (this.x > maxX) {
        this.x = maxX;
        if (this.vx > 0) this.vx *= -0.15;
      }

      if (this.y < minY) {
        this.y = minY;
        if (this.vy < 0) this.vy *= -0.15;
      } else if (this.y > maxY) {
        this.y = maxY;
        if (this.vy > 0) this.vy *= -0.15;
      }

      // 5. Animation state (facing, forward lean, stride)
      const speed = Math.hypot(this.vx, this.vy);
      this.speedNorm = clamp(speed / this.maxSpeed, 0, 1.5);

      if (Math.abs(this.vx) > 12) {
        this.facing = this.vx >= 0 ? 1 : -1;
      }
      this.facingScale = lerp(this.facingScale, this.facing, Math.min(1, dt * 14));

      const targetLean = clamp((this.vx / this.maxSpeed) * 0.24, -0.34, 0.34);
      this.lean = lerp(this.lean, targetLean, Math.min(1, dt * 11));

      if (speed > 20) {
        this.stridePhase += dt * (4.5 + Math.min(speed, this.maxSpeed * 1.4) * 0.028);
      }

      // 6. Flowing cloak chain trailing behind shoulder anchor
      const anchorX = this.x - this.facingScale * 5;
      const anchorY = this.y - this.bodyHeight * 0.62 + Math.sin(this.idlePhase * 3.2) * 1.6;
      this.cloak[0].x = anchorX;
      this.cloak[0].y = anchorY;

      const segLen = 8.5;
      for (let i = 1; i < this.cloak.length; i++) {
        const prev = this.cloak[i - 1];
        const curr = this.cloak[i];
        // Slight backward billow & gentle vertical float
        const targetX = prev.x - this.facingScale * (3.5 + this.speedNorm * 3.5);
        const targetY = prev.y + 6.5 + Math.sin(this.idlePhase * 5.2 - i * 0.85) * (1.2 + this.speedNorm * 1.4);

        curr.x = lerp(curr.x, targetX, Math.min(1, dt * 14));
        curr.y = lerp(curr.y, targetY, Math.min(1, dt * 14));

        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > segLen) {
          curr.x = prev.x + (dx / d) * segLen;
          curr.y = prev.y + (dy / d) * segLen;
        }
      }

      // 7. Afterimage trail while dashing or moving briskly
      this.afterimageTimer -= dt;
      if ((this.dashTimer > 0 && this.afterimageTimer <= 0) || (speed > 180 && this.afterimageTimer <= 0)) {
        this.afterimageTimer = this.dashTimer > 0 ? 0.026 : 0.055;
        this.afterimages.push({
          x: this.x,
          y: this.y,
          facingScale: this.facingScale,
          lean: this.lean,
          stride: this.stridePhase,
          alpha: this.dashTimer > 0 ? 0.42 : 0.16,
          cyan: this.dashTimer > 0,
        });
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].alpha -= dt * (this.afterimages[i].cyan ? 1.8 : 0.9);
        if (this.afterimages[i].alpha <= 0) {
          this.afterimages.splice(i, 1);
        }
      }

      // 8. Ambient glowing sparks trailing behind silhouette
      this.sparkTimer -= dt;
      if (this.sparkTimer <= 0) {
        this.sparkTimer = speed > 60 ? 0.055 : 0.18;
        this.sparks.push({
          x: this.x + (Math.random() - 0.5) * 18,
          y: this.y - 12 - Math.random() * 44,
          vx: -this.vx * 0.12 + (Math.random() - 0.5) * 26,
          vy: -18 - Math.random() * 34,
          r: 1.0 + Math.random() * 1.9,
          life: 0.45 + Math.random() * 0.45,
          maxLife: 0.9,
          cyan: this.dashTimer > 0 || Math.random() > 0.72,
        });
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
        }
      }
    }

    _emitBurst(count, isCyan) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 150;
        this.sparks.push({
          x: this.x,
          y: this.y - this.bodyHeight * 0.5,
          vx: Math.cos(a) * spd - this.dashDirX * 80,
          vy: Math.sin(a) * spd - this.dashDirY * 80,
          r: 1.4 + Math.random() * 2.2,
          life: 0.32 + Math.random() * 0.28,
          maxLife: 0.6,
          cyan: isCyan || Math.random() > 0.45,
        });
      }
    }

    render(ctx) {
      const isDashing = this.dashTimer > 0;

      // 1. Ground glow pool & soft contact shadow beneath silhouette
      this._renderGroundLight(ctx, isDashing);

      // 2. Flowing energy cloak ribbon behind figure
      this._renderCloak(ctx, isDashing);

      // 3. Fading afterimage silhouettes
      for (const img of this.afterimages) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        this._drawFigureSilhouette(ctx, {
          x: img.x,
          y: img.y,
          facingScale: img.facingScale,
          lean: img.lean,
          stride: img.stride,
          bob: 0,
          rimColor: img.cyan
            ? `rgba(99, 226, 232, ${img.alpha})`
            : `rgba(255, 174, 72, ${img.alpha})`,
          fillColor: img.cyan
            ? `rgba(99, 226, 232, ${img.alpha * 0.32})`
            : `rgba(255, 132, 34, ${img.alpha * 0.22})`,
          rimWidth: 2,
          isEcho: true,
        });
        ctx.restore();
      }

      // 4. Wide ambient halo lighting nearby lab background
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloR = isDashing ? 115 : 88;
      const haloX = this.x;
      const haloY = this.y - this.bodyHeight * 0.52;
      const halo = ctx.createRadialGradient(haloX, haloY, 6, haloX, haloY, haloR);
      if (isDashing) {
        halo.addColorStop(0, "rgba(120, 235, 245, 0.28)");
        halo.addColorStop(0.4, "rgba(255, 176, 72, 0.16)");
        halo.addColorStop(1, "rgba(255, 120, 20, 0)");
      } else {
        halo.addColorStop(0, `rgba(255, 188, 92, ${0.22 * this.glowPulse})`);
        halo.addColorStop(0.45, `rgba(255, 120, 28, ${0.1 * this.glowPulse})`);
        halo.addColorStop(1, "rgba(255, 100, 16, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(haloX, haloY, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Primary glowing obsidian silhouette
      const bob =
        Math.sin(this.idlePhase * 3.0) * 1.8 -
        Math.abs(Math.sin(this.stridePhase)) * (this.speedNorm * 3.5);

      // Soft outer glow pass
      ctx.save();
      ctx.shadowColor = isDashing ? "rgba(99, 226, 232, 0.95)" : "rgba(255, 162, 54, 0.9)";
      ctx.shadowBlur = isDashing ? 22 : 16;
      this._drawFigureSilhouette(ctx, {
        x: this.x,
        y: this.y,
        facingScale: this.facingScale,
        lean: this.lean,
        stride: this.stridePhase,
        bob,
        rimColor: isDashing ? "#aef8fc" : "#ffd28a",
        fillColor: "#06080d",
        rimWidth: 2.3,
        isEcho: false,
      });
      ctx.restore();

      // Crisp incandescent core rim line pass (torso & head rim without filling limbs solid)
      this._drawFigureSilhouette(ctx, {
        x: this.x,
        y: this.y,
        facingScale: this.facingScale,
        lean: this.lean,
        stride: this.stridePhase,
        bob,
        rimColor: isDashing ? "#e8fdff" : "#fff5da",
        fillColor: null,
        rimWidth: 1.05,
        isEcho: false,
        skipLimbs: true,
      });

      // 6. Floating sparks
      this._renderSparks(ctx);
    }

    _renderGroundLight(ctx, isDashing) {
      ctx.save();
      ctx.translate(this.x, this.y + 4);
      ctx.scale(1, 0.3);

      // Soft grounding shadow
      const sh = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      sh.addColorStop(0, "rgba(0, 0, 0, 0.72)");
      sh.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // Glowing tungsten reflection pool beneath feet
      ctx.globalCompositeOperation = "lighter";
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 48);
      if (isDashing) {
        glow.addColorStop(0, "rgba(120, 238, 246, 0.34)");
        glow.addColorStop(1, "rgba(99, 226, 232, 0)");
      } else {
        glow.addColorStop(0, `rgba(255, 178, 76, ${0.26 * this.glowPulse})`);
        glow.addColorStop(1, "rgba(255, 110, 24, 0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderCloak(ctx, isDashing) {
      if (this.cloak.length < 2) return;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let i = 0; i < this.cloak.length - 1; i++) {
        const a = this.cloak[i];
        const b = this.cloak[i + 1];
        const t = 1 - i / this.cloak.length;

        ctx.strokeStyle = isDashing
          ? `rgba(99, 226, 232, ${0.42 * t})`
          : `rgba(255, 152, 48, ${0.34 * t})`;
        ctx.lineWidth = Math.max(2, 11 * t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = isDashing
          ? `rgba(225, 253, 255, ${0.55 * t})`
          : `rgba(255, 232, 178, ${0.42 * t})`;
        ctx.lineWidth = Math.max(1, 3.2 * t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawFigureSilhouette(ctx, opts) {
      const {
        x,
        y,
        facingScale,
        lean,
        stride,
        bob,
        rimColor,
        fillColor,
        rimWidth,
        isEcho,
        skipLimbs,
      } = opts;
      const moveAmt = Math.min(1, this.speedNorm);
      const legSwing = Math.sin(stride) * 10.5 * moveAmt;
      const armSwing = -Math.sin(stride) * 7.5 * moveAmt;

      ctx.save();
      ctx.translate(x, y + bob);
      ctx.rotate(lean);
      ctx.scale(facingScale, 1);

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (!skipLimbs) {
        // Back leg
        ctx.beginPath();
        ctx.moveTo(-2, -23);
        ctx.lineTo(-4 - legSwing, -2);
        if (rimColor) {
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 6.2;
          ctx.stroke();
        }
        if (fillColor && !isEcho) {
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 3.6;
          ctx.stroke();
        }

        // Front leg
        ctx.beginPath();
        ctx.moveTo(3, -23);
        ctx.lineTo(4 + legSwing, -2);
        if (rimColor) {
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 6.4;
          ctx.stroke();
        }
        if (fillColor && !isEcho) {
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 3.8;
          ctx.stroke();
        }

        // Back arm
        ctx.beginPath();
        ctx.moveTo(-4, -42);
        ctx.lineTo(-10 - armSwing * 0.7, -26);
        if (rimColor) {
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 5;
          ctx.stroke();
        }
        if (fillColor && !isEcho) {
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
      }

      // Sleek tapered humanoid torso
      ctx.beginPath();
      ctx.moveTo(-8.5, -45);
      ctx.quadraticCurveTo(0, -49, 9.5, -44);
      ctx.lineTo(6.5, -21);
      ctx.lineTo(-6.5, -21);
      ctx.closePath();
      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      }
      if (rimColor) {
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = rimWidth;
        ctx.stroke();
      }

      if (!skipLimbs) {
        // Front arm
        ctx.beginPath();
        ctx.moveTo(6, -42);
        ctx.lineTo(11 + armSwing * 0.85, -26);
        if (rimColor) {
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 5;
          ctx.stroke();
        }
        if (fillColor && !isEcho) {
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
      }

      // Subtle glowing filament core chest node (ties player into lab theme)
      if (!isEcho && fillColor) {
        ctx.fillStyle = this.dashTimer > 0 ? "#8cf5fb" : "#ffbd5c";
        ctx.beginPath();
        ctx.arc(2.5, -35, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized sleek hooded head
      ctx.beginPath();
      ctx.ellipse(1, -56, 8.2, 9.2, 0.08, 0, Math.PI * 2);
      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      }
      if (rimColor) {
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = rimWidth;
        ctx.stroke();
      }

      // Bright glowing visor eye slit oriented forward
      if (!isEcho && fillColor) {
        ctx.fillStyle = this.dashTimer > 0 ? "#e8fdff" : "#fff5d2";
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(1.8, -58.2, 6.2, 2.6, 1.3)
          : ctx.rect(1.8, -58.2, 6.2, 2.6);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderSparks(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const s of this.sparks) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle = s.cyan
          ? `rgba(118, 236, 245, ${a * 0.78})`
          : `rgba(255, 198, 102, ${a * 0.85})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  window.Player = Player;
})();
