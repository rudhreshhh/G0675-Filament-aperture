"use strict";

/**
 * Unified Keyboard + Responsive Mobile Touch Input Controller
 * - Keyboard: Arrow keys + WASD for smooth 4/8-way movement; Shift / Space for dash.
 * - Mobile Touch: Multi-touch safe virtual analog joystick (bottom-left)
 *   plus dedicated dash button with live cooldown ring (bottom-right).
 * - Desktop Fallback: Hold/drag anywhere on the canvas to guide the player.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  class InputControls {
    constructor(canvas, onDash) {
      this.canvas = canvas;
      this.onDash = typeof onDash === "function" ? onDash : () => {};

      // Keyboard state
      this.keys = new Set();

      // Canvas hold-to-steer state (used when neither keyboard nor joystick is active)
      this.pointer = {
        x: 0,
        y: 0,
        down: false,
        pointerId: null,
      };

      // Virtual joystick state (multi-touch isolated)
      this.joystickEl = document.getElementById("touchJoystick");
      this.knobEl = document.getElementById("touchKnob");
      this.dirArrows = {
        up: document.querySelector(".pad-arrow--up"),
        down: document.querySelector(".pad-arrow--down"),
        left: document.querySelector(".pad-arrow--left"),
        right: document.querySelector(".pad-arrow--right"),
      };
      this.joyState = {
        active: false,
        pointerId: null,
        x: 0, // normalized [-1, 1]
        y: 0,
        maxRadius: 42,
      };

      // Dash button state & cooldown ring
      this.dashBtnEl = document.getElementById("touchDash");
      this.dashRingEl = document.getElementById("touchDashRing");
      this.dashCircumference = 2 * Math.PI * 28;
      if (this.dashRingEl) {
        this.dashRingEl.style.strokeDasharray = `${this.dashCircumference}`;
        this.dashRingEl.style.strokeDashoffset = "0";
      }

      // Unified movement output read by Player.update()
      this.moveX = 0;
      this.moveY = 0;

      this._bindEvents();
    }

    _enableTouchUI() {
      if (!document.body.classList.contains("touch-active")) {
        document.body.classList.add("touch-active");
      }
    }

    _bindEvents() {
      const navCodes = new Set([
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Space",
      ]);

      window.addEventListener("keydown", (event) => {
        if (navCodes.has(event.code)) {
          event.preventDefault();
        }
        const key = event.key ? event.key.toLowerCase() : "";
        const isFreshPress = !this.keys.has(event.code);

        this.keys.add(event.code);
        if (key === "w" || key === "a" || key === "s" || key === "d") {
          this.keys.add(`key:${key}`);
        }

        if (
          isFreshPress &&
          (event.code === "ShiftLeft" ||
            event.code === "ShiftRight" ||
            event.code === "Space")
        ) {
          this.onDash();
        }
      });

      window.addEventListener("keyup", (event) => {
        const key = event.key ? event.key.toLowerCase() : "";
        this.keys.delete(event.code);
        if (key === "w" || key === "a" || key === "s" || key === "d") {
          this.keys.delete(`key:${key}`);
        }
      });

      const resetAll = () => {
        this.keys.clear();
        this.pointer.down = false;
        this.pointer.pointerId = null;
        this._resetJoystick();
        if (this.dashBtnEl) {
          this.dashBtnEl.classList.remove("is-pressed");
        }
      };

      window.addEventListener("blur", resetAll);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) resetAll();
      });

      // Reveal touch UI automatically if user touches screen on hybrid devices
      window.addEventListener(
        "touchstart",
        () => {
          this._enableTouchUI();
        },
        { passive: true, once: true }
      );

      // Canvas direct pointer/drag steering (ignored when interacting with touch controls)
      this.canvas.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "touch") {
          this._enableTouchUI();
        }
        if (this.pointer.pointerId !== null) return;
        this.pointer.pointerId = event.pointerId;
        this.pointer.x = event.clientX;
        this.pointer.y = event.clientY;
        this.pointer.down = true;
      });

      window.addEventListener("pointermove", (event) => {
        if (this.pointer.pointerId === event.pointerId) {
          this.pointer.x = event.clientX;
          this.pointer.y = event.clientY;
        } else if (this.pointer.pointerId === null && event.pointerType === "mouse") {
          this.pointer.x = event.clientX;
          this.pointer.y = event.clientY;
        }
      });

      const releaseCanvasPointer = (event) => {
        if (this.pointer.pointerId === event.pointerId) {
          this.pointer.down = false;
          this.pointer.pointerId = null;
        }
      };
      window.addEventListener("pointerup", releaseCanvasPointer);
      window.addEventListener("pointercancel", releaseCanvasPointer);

      // Virtual analog joystick events
      if (this.joystickEl) {
        this.joystickEl.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.pointerType === "touch") this._enableTouchUI();
          if (this.joyState.pointerId !== null) return;

          this.joyState.pointerId = event.pointerId;
          this.joyState.active = true;
          this.joystickEl.classList.add("is-active");
          if (this.joystickEl.setPointerCapture) {
            try {
              this.joystickEl.setPointerCapture(event.pointerId);
            } catch (_) {
              // Ignore capture failures on synthetic events
            }
          }
          this._updateJoystickFromPoint(event.clientX, event.clientY);
        });

        this.joystickEl.addEventListener("pointermove", (event) => {
          if (this.joyState.pointerId !== event.pointerId) return;
          event.preventDefault();
          this._updateJoystickFromPoint(event.clientX, event.clientY);
        });

        const releaseJoy = (event) => {
          if (this.joyState.pointerId !== event.pointerId) return;
          this._resetJoystick();
        };
        this.joystickEl.addEventListener("pointerup", releaseJoy);
        this.joystickEl.addEventListener("pointercancel", releaseJoy);
        this.joystickEl.addEventListener("lostpointercapture", releaseJoy);
      }

      // Dedicated mobile dash button events
      if (this.dashBtnEl) {
        this.dashBtnEl.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.pointerType === "touch") this._enableTouchUI();
          this.dashBtnEl.classList.add("is-pressed");
          this.onDash();
        });

        const releaseDash = () => {
          this.dashBtnEl.classList.remove("is-pressed");
        };
        this.dashBtnEl.addEventListener("pointerup", releaseDash);
        this.dashBtnEl.addEventListener("pointercancel", releaseDash);
        this.dashBtnEl.addEventListener("pointerleave", releaseDash);
      }
    }

    _updateJoystickFromPoint(clientX, clientY) {
      if (!this.joystickEl || !this.knobEl) return;
      const rect = this.joystickEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxRadius = Math.max(24, rect.width * 0.34);
      this.joyState.maxRadius = maxRadius;

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (dist > maxRadius) {
        const s = maxRadius / dist;
        dx *= s;
        dy *= s;
      }

      this.knobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

      const rawMag = dist / maxRadius;
      const deadzone = 0.12;
      if (rawMag < deadzone) {
        this.joyState.x = 0;
        this.joyState.y = 0;
      } else {
        const scaledMag = clamp((rawMag - deadzone) / (1 - deadzone), 0, 1);
        const nx = dist > 0 ? dx / dist : 0;
        const ny = dist > 0 ? dy / dist : 0;
        this.joyState.x = nx * scaledMag;
        this.joyState.y = ny * scaledMag;
      }

      this._updateDirectionHighlights(this.joyState.x, this.joyState.y);
    }

    _resetJoystick() {
      this.joyState.active = false;
      this.joyState.pointerId = null;
      this.joyState.x = 0;
      this.joyState.y = 0;
      if (this.joystickEl) {
        this.joystickEl.classList.remove("is-active");
      }
      if (this.knobEl) {
        this.knobEl.style.transform = "translate3d(0px, 0px, 0px)";
      }
      this._updateDirectionHighlights(0, 0);
    }

    _updateDirectionHighlights(x, y) {
      const thresh = 0.3;
      if (this.dirArrows.up) this.dirArrows.up.classList.toggle("is-lit", y < -thresh);
      if (this.dirArrows.down) this.dirArrows.down.classList.toggle("is-lit", y > thresh);
      if (this.dirArrows.left) this.dirArrows.left.classList.toggle("is-lit", x < -thresh);
      if (this.dirArrows.right) this.dirArrows.right.classList.toggle("is-lit", x > thresh);
    }

    /**
     * Computes normalized movement input for the current frame.
     * Priority: Keyboard > Virtual Joystick > Canvas drag-to-steer.
     */
    sample(playerX, playerYCenter) {
      let kx = 0;
      let ky = 0;

      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.keys.has("key:a")) kx -= 1;
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.keys.has("key:d")) kx += 1;
      if (this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.keys.has("key:w")) ky -= 1;
      if (this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.keys.has("key:s")) ky += 1;

      if (kx !== 0 || ky !== 0) {
        const mag = Math.hypot(kx, ky);
        this.moveX = kx / mag;
        this.moveY = ky / mag;
        this._updateDirectionHighlights(this.moveX, this.moveY);
        return;
      }

      if (this.joyState.active) {
        this.moveX = this.joyState.x;
        this.moveY = this.joyState.y;
        return;
      }

      if (this.pointer.down) {
        const dx = this.pointer.x - playerX;
        const dy = this.pointer.y - playerYCenter;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          this.moveX = dx / dist;
          this.moveY = dy / dist;
          return;
        }
      }

      this.moveX = 0;
      this.moveY = 0;
      this._updateDirectionHighlights(0, 0);
    }

    updateDashCooldown(remaining, total) {
      if (!this.dashBtnEl || !this.dashRingEl) return;
      const ratio = total > 0 ? clamp(remaining / total, 0, 1) : 0;
      this.dashBtnEl.classList.toggle("is-cooling", ratio > 0.01);
      // Full ring when ready (offset = 0); depletes during cooldown then refills
      const offset = this.dashCircumference * ratio;
      this.dashRingEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
    }
  }

  window.InputControls = InputControls;
})();
