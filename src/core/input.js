/**
 * Unified input: keyboard + mouse on desktop, touch joystick + drag-look on
 * phones. Both write into the same tiny state object so the player controller
 * never has to know which device it is running on.
 */

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();

    /** Analog movement, y = forward, x = strafe, both in [-1, 1]. */
    this.moveX = 0;
    this.moveY = 0;

    /** Accumulated look delta, consumed once per frame. */
    this._lookX = 0;
    this._lookY = 0;

    this.jump = false;
    this.jumpPressed = false;
    this.sprint = false;
    this.sensitivity = 1;

    // --- vehicle controls -------------------------------------------------
    /** Edge-triggered: set on keydown, cleared by consumeInteract(). */
    this.interact = false;
    this.interactPressed = false;
    /** Space while driving: brake on the ground, climb in the air. */
    this.brake = false;
    /** -1..1 vertical input for aircraft. */
    this.lift = 0;

    this.isTouch = window.matchMedia('(pointer: coarse)').matches;
    this.pointerLocked = false;

    this._joyId = null;
    this._joyOrigin = { x: 0, y: 0 };
    this._lookId = null;
    this._lookLast = { x: 0, y: 0 };
    this._mouseDown = false;

    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      // never swallow browser shortcuts
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ') {
        this.jump = true;
        this.jumpPressed = true;
        e.preventDefault();
      }
      if (k === 'shift') this.sprint = true;
      if (k === 'e') {
        this.interact = true;
        this.interactPressed = true;
      }
      if (k === ' ') this.brake = true;
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === ' ') {
        this.jump = false;
        this.brake = false;
      }
      if (k === 'shift') this.sprint = false;
      if (k === 'e') this.interact = false;
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.jump = false;
      this.sprint = false;
      this.brake = false;
      this.interact = false;
      this.lift = 0;
      this.moveX = this.moveY = 0;
    });

    // --- mouse ------------------------------------------------------------
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this._mouseDown = true;
      if (e.button === 0 && !this.isTouch && !this.pointerLocked) {
        this.canvas.requestPointerLock?.();
      }
    });

    window.addEventListener('mouseup', () => {
      this._mouseDown = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this._lookX += e.movementX;
        this._lookY += e.movementY;
      } else if (this._mouseDown) {
        this._lookX += e.movementX || 0;
        this._lookY += e.movementY || 0;
      }
    });

    // --- touch ------------------------------------------------------------
    const c = this.canvas;

    c.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'touch') return;
        c.setPointerCapture?.(e.pointerId);
        const half = window.innerWidth / 2;
        if (e.clientX < half && this._joyId === null) {
          this._joyId = e.pointerId;
          this._joyOrigin.x = e.clientX;
          this._joyOrigin.y = e.clientY;
          this.onJoystick?.(true, e.clientX, e.clientY, 0, 0);
        } else if (this._lookId === null) {
          this._lookId = e.pointerId;
          this._lookLast.x = e.clientX;
          this._lookLast.y = e.clientY;
        }
      },
      { passive: true }
    );

    c.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'touch') return;
        if (e.pointerId === this._joyId) {
          const dx = e.clientX - this._joyOrigin.x;
          const dy = e.clientY - this._joyOrigin.y;
          const R = 62;
          const len = Math.hypot(dx, dy) || 1;
          const cl = Math.min(len, R);
          this.moveX = (dx / len) * (cl / R);
          this.moveY = -(dy / len) * (cl / R);
          this.onJoystick?.(true, this._joyOrigin.x, this._joyOrigin.y, dx, dy);
        } else if (e.pointerId === this._lookId) {
          this._lookX += (e.clientX - this._lookLast.x) * 1.6;
          this._lookY += (e.clientY - this._lookLast.y) * 1.6;
          this._lookLast.x = e.clientX;
          this._lookLast.y = e.clientY;
        }
      },
      { passive: true }
    );

    const endTouch = (e) => {
      if (e.pointerId === this._joyId) {
        this._joyId = null;
        this.moveX = 0;
        this.moveY = 0;
        this.onJoystick?.(false, 0, 0, 0, 0);
      }
      if (e.pointerId === this._lookId) this._lookId = null;
    };
    c.addEventListener('pointerup', endTouch, { passive: true });
    c.addEventListener('pointercancel', endTouch, { passive: true });

    // block the context menu; scrolling is already handled by touch-action:none
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Keyboard axes, merged with the touch joystick. */
  pollKeyboard() {
    // vertical axis for aircraft: space climbs, shift descends
    this.lift = (this.keys.has(' ') ? 1 : 0) - (this.keys.has('shift') ? 1 : 0);
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) y += 1;
    if (k.has('s') || k.has('arrowdown')) y -= 1;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;

    if (x || y) {
      const len = Math.hypot(x, y) || 1;
      this.moveX = x / len;
      this.moveY = y / len;
    } else if (this._joyId === null) {
      this.moveX = 0;
      this.moveY = 0;
    }
  }

  /** Read and clear the accumulated look delta. */
  consumeLook() {
    const out = { x: this._lookX, y: this._lookY };
    this._lookX = 0;
    this._lookY = 0;
    return out;
  }

  /** Called by the on-screen buttons. */
  setJump(v) {
    this.jump = v;
    if (v) this.jumpPressed = true;
  }

  setSprint(v) {
    this.sprint = v;
  }

  /** On-screen button for enter/exit. */
  setInteract(v) {
    if (v) {
      this.interact = true;
      this.interactPressed = true;
    } else {
      this.interact = false;
    }
  }

  /** Read and clear the edge-triggered interact press. */
  consumeInteract() {
    const v = this.interactPressed;
    this.interactPressed = false;
    return v;
  }
}
