"use strict";

/**
 * Unified Keyboard + Mouse + Responsive Mobile Touch Input Controller
 * - Movement: Arrow keys / WASD, virtual analog joystick (mobile), or canvas drag.
 * - Dash: Shift / Space or mobile DASH button (with live cooldown ring).
 * - Aperture Activation: E / Enter, clicking the circular aperture, or mobile ACTIVATE button.
 * - Light Focus: Q / F (or [ / ]), mouse wheel, or mobile focus slider when active.
 */
(function () {
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  class InputControls {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.onDash = typeof callbacks.onDash === "function" ? callbacks.onDash : () => {};
      this.onToggleAperture =
        typeof callbacks.onToggleAperture === "function" ? callbacks.onToggleAperture : () => {};
      this.onAdjustFocus =
        typeof callbacks.onAdjustFocus === "function" ? callbacks.onAdjustFocus : () => {};
      this.onSetFocus =
        typeof callbacks.onSetFocus === "function" ? callbacks.onSetFocus : () => {};
      this.onCanvasClick =
        typeof callbacks.onCanvasClick === "function" ? callbacks.onCanvasClick : () => {};
      this.onSpawnOrb =
        typeof callbacks.onSpawnOrb === "function" ? callbacks.onSpawnOrb : () => {};
      this.onCycleAperture =
        typeof callbacks.onCycleAperture === "function" ? callbacks.onCycleAperture : () => {};

      // Keyboard state
      this.keys = new Set();

      // Pointer & aim state
      this.pointer = {
        x: 0,
        y: 0,
        down: false,
        pointerId: null,
        hasMoved: false,
        lastMoveTime: 0,
      };
      this.pointerDownPos = { x: 0, y: 0 };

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
        x: 0,
        y: 0,
        maxRadius: 42,
      };

      // Mobile dash button state & cooldown ring
      this.dashBtnEl = document.getElementById("touchDash");
      this.dashRingEl = document.getElementById("touchDashRing");
      this.dashCircumference = 2 * Math.PI * 28;
      if (this.dashRingEl) {
        this.dashRingEl.style.strokeDasharray = `${this.dashCircumference}`;
        this.dashRingEl.style.strokeDashoffset = "0";
      }

      // Mobile aperture activate & focus controls
      this.activateBtnEl = document.getElementById("touchActivate");
      this.focusBarEl = document.getElementById("touchFocusBar");
      this.focusSliderEl = document.getElementById("touchFocusSlider");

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
        "Tab",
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

        if (isFreshPress) {
          if (
            event.code === "ShiftLeft" ||
            event.code === "ShiftRight" ||
            event.code === "Space"
          ) {
            this.onDash();
          } else if (event.code === "KeyE" || event.code === "Enter") {
            this.onToggleAperture(false);
          } else if (event.code === "KeyB") {
            this.onSpawnOrb();
          } else if (event.code === "Tab") {
            this.onCycleAperture();
          }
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
        if (this.dashBtnEl) this.dashBtnEl.classList.remove("is-pressed");
        if (this.activateBtnEl) this.activateBtnEl.classList.remove("is-pressed");
      };

      window.addEventListener("blur", resetAll);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) resetAll();
      });

      // Mouse wheel tightens / widens aperture light focus
      window.addEventListener(
        "wheel",
        (event) => {
          const delta = Math.sign(event.deltaY) * 0.07;
          if (delta !== 0) {
            this.onAdjustFocus(delta);
          }
        },
        { passive: true }
      );

      // Reveal touch UI automatically on first touch for hybrid devices
      window.addEventListener(
        "touchstart",
        () => {
          this._enableTouchUI();
        },
        { passive: true, once: true }
      );

      // Canvas direct pointer steering & click-to-toggle aperture
      this.canvas.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "touch") {
          this._enableTouchUI();
        }
        if (this.pointer.pointerId !== null) return;
        this.pointer.pointerId = event.pointerId;
        this.pointer.x = event.clientX;
        this.pointer.y = event.clientY;
        this.pointer.down = true;
        this.pointer.hasMoved = true;
        this.pointer.lastMoveTime = performance.now();
        this.pointerDownPos.x = event.clientX;
        this.pointerDownPos.y = event.clientY;
      });

      window.addEventListener("pointermove", (event) => {
        if (this.pointer.pointerId === event.pointerId) {
          this.pointer.x = event.clientX;
          this.pointer.y = event.clientY;
          this.pointer.hasMoved = true;
          this.pointer.lastMoveTime = performance.now();
        } else if (this.pointer.pointerId === null && event.pointerType === "mouse") {
          this.pointer.x = event.clientX;
          this.pointer.y = event.clientY;
          this.pointer.hasMoved = true;
          this.pointer.lastMoveTime = performance.now();
        }
      });

      const releaseCanvasPointer = (event) => {
        if (this.pointer.pointerId === event.pointerId) {
          const moveDist = Math.hypot(
            event.clientX - this.pointerDownPos.x,
            event.clientY - this.pointerDownPos.y
          );
          if (moveDist < 10) {
            this.onCanvasClick(event.clientX, event.clientY);
          }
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

      // Dedicated mobile dash button
      if (this.dashBtnEl) {
        this.dashBtnEl.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.pointerType === "touch") this._enableTouchUI();
          this.dashBtnEl.classList.add("is-pressed");
          this.onDash();
        });

        const releaseDash = () => this.dashBtnEl.classList.remove("is-pressed");
        this.dashBtnEl.addEventListener("pointerup", releaseDash);
        this.dashBtnEl.addEventListener("pointercancel", releaseDash);
        this.dashBtnEl.addEventListener("pointerleave", releaseDash);
      }

      // Dedicated mobile aperture activate/focus button
      if (this.activateBtnEl) {
        this.activateBtnEl.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.pointerType === "touch") this._enableTouchUI();
          this.activateBtnEl.classList.add("is-pressed");
          this.onToggleAperture(true);
        });

        const releaseAct = () => this.activateBtnEl.classList.remove("is-pressed");
        this.activateBtnEl.addEventListener("pointerup", releaseAct);
        this.activateBtnEl.addEventListener("pointercancel", releaseAct);
        this.activateBtnEl.addEventListener("pointerleave", releaseAct);
      }

      // Mobile / touch focus slider (tight <-> wide)
      if (this.focusSliderEl) {
        const stopProp = (event) => event.stopPropagation();
        this.focusSliderEl.addEventListener("pointerdown", stopProp);
        this.focusSliderEl.addEventListener("touchstart", stopProp, { passive: true });
        this.focusSliderEl.addEventListener("input", () => {
          const val = parseFloat(this.focusSliderEl.value);
          if (!Number.isNaN(val)) {
            this.onSetFocus(val);
          }
        });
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
      if (this.joystickEl) this.joystickEl.classList.remove("is-active");
      if (this.knobEl) this.knobEl.style.transform = "translate3d(0px, 0px, 0px)";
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
     * Returns continuous focus adjustment speed (-1 narrow .. +1 wide) from keyboard.
     */
    getFocusDelta(dt) {
      let dir = 0;
      if (this.keys.has("KeyQ") || this.keys.has("BracketLeft") || this.keys.has("Minus")) {
        dir -= 1;
      }
      if (this.keys.has("KeyF") || this.keys.has("BracketRight") || this.keys.has("Equal")) {
        dir += 1;
      }
      return dir * dt * 0.85;
    }

    /**
     * Returns the preferred aim point for the focused aperture light beam.
     * Uses mouse/touch pointer if moved recently; otherwise follows the player silhouette.
     */
    getAimTarget(playerX, playerYCenter) {
      const pointerRecent =
        this.pointer.hasMoved && performance.now() - this.pointer.lastMoveTime < 2800;
      if (pointerRecent) {
        return { x: this.pointer.x, y: this.pointer.y };
      }
      return { x: playerX, y: playerYCenter };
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
      const offset = this.dashCircumference * ratio;
      this.dashRingEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
    }

    updateApertureUI(isActive, inRange, focusValue, targetId = "") {
      if (this.activateBtnEl) {
        this.activateBtnEl.classList.toggle("is-active", isActive);
        this.activateBtnEl.classList.toggle("is-ready", !isActive && inRange);
        const suffix = targetId ? ` ${targetId}` : "";
        this.activateBtnEl.textContent = isActive ? `CLOSE${suffix}` : `IRIS${suffix}`;
      }
      if (this.focusBarEl) {
        this.focusBarEl.classList.toggle("is-visible", isActive);
      }
      if (this.focusSliderEl && document.activeElement !== this.focusSliderEl) {
        this.focusSliderEl.value = focusValue.toFixed(2);
      }
    }
  }

  window.InputControls = InputControls;
})();
