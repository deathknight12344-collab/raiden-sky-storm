import { CANVAS_H, CANVAS_W } from '../config/constants';
import type { GameState } from '../game/gameState';
import { audioSys } from './audioSystem';
import { saveSys } from './saveSystem';

export interface InputCallbacks {
  onTriggerUlt: () => void;
  onTriggerReflect?: () => void;
  onAutoPause: () => void;
  onOrientationPause?: () => void;
  onCycleUlt?: () => void;
  onTogglePause?: () => void;
  onGamepadChange?: (connected: boolean, name: string) => void;
}

export interface GamepadMoveVector {
  moveX: number;
  moveY: number;
  connected: boolean;
}

const GAMEPAD_DEADZONE = 0.18;

function isButtonPressed(gp: Gamepad, idx: number): boolean {
  const btn = gp.buttons[idx];
  return !!(btn && (btn.pressed || btn.value > 0.5));
}

export class InputSystem {
  readonly keys: Record<string, boolean> = {};
  private touchId: number | null = null;
  private touch2Id: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private lastTouch2X = 0;
  private lastTouch2Y = 0;
  private mouseDown = false;
  private lastViewportW = typeof window !== 'undefined' ? window.innerWidth : 0;
  private lastIsPortrait =
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false;

  // Gamepad edge-trigger state
  private prevUltPressed = false;
  private prevReflectPressed = false;
  private prevCyclePressed = false;
  private prevPausePressed = false;
  private gamepadConnected = false;
  private lastGpMoveX = 0;
  private lastGpMoveY = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly state: GameState;
  private readonly callbacks: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, state: GameState, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.state = state;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  resetPointer(): void {
    this.touchId = null;
    this.touch2Id = null;
    this.mouseDown = false;
  }

  isGamepadConnected(): boolean {
    return this.gamepadConnected;
  }

  /** Returns current directional intent vector (keyboard + gamepad) for tactical dashes */
  getMoveIntent(): { x: number; y: number } {
    let dx = this.lastGpMoveX;
    let dy = this.lastGpMoveY;
    if (this.keys['ArrowLeft'] || this.keys['KeyA']) dx -= 1;
    if (this.keys['ArrowRight'] || this.keys['KeyD']) dx += 1;
    if (this.keys['ArrowUp'] || this.keys['KeyW']) dy -= 1;
    if (this.keys['ArrowDown'] || this.keys['KeyS']) dy += 1;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    return { x: dx, y: dy };
  }

  /**
   * Polls connected Bluetooth/USB gamepads via Web Gamepad API:
   * - Left analog stick (axes[0], axes[1]) & D-pad (buttons[12..15]) -> movement
   * - A (button 0) / X (button 2) -> trigger Ultimate
   * - B (button 1) / R1 (button 5) -> trigger Phase Reflect
   * - Y (button 3) / L1 (button 4) -> cycle Ultimate
   * - Start (button 9) -> toggle Pause
   */
  pollGamepad(): GamepadMoveVector {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      this.lastGpMoveX = 0;
      this.lastGpMoveY = 0;
      return { moveX: 0, moveY: 0, connected: false };
    }

    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) {
        activePad = p;
        break;
      }
    }

    if (!activePad) {
      this.prevUltPressed = false;
      this.prevReflectPressed = false;
      this.prevCyclePressed = false;
      this.prevPausePressed = false;
      this.gamepadConnected = false;
      this.lastGpMoveX = 0;
      this.lastGpMoveY = 0;
      return { moveX: 0, moveY: 0, connected: false };
    }

    this.gamepadConnected = true;

    // Start button (9): toggle pause even while paused
    const pausePressed = isButtonPressed(activePad, 9);
    if (pausePressed && !this.prevPausePressed && this.state.running) {
      this.callbacks.onTogglePause?.();
    }
    this.prevPausePressed = pausePressed;

    // A (0) or X (2): trigger Ultimate
    const ultPressed = isButtonPressed(activePad, 0) || isButtonPressed(activePad, 2);
    if (ultPressed && !this.prevUltPressed && this.state.running && !this.state.paused) {
      audioSys.init();
      this.callbacks.onTriggerUlt();
    }
    this.prevUltPressed = ultPressed;

    // B (1) or R1 (5): trigger Phase Reflect
    const reflectPressed = isButtonPressed(activePad, 1) || isButtonPressed(activePad, 5);
    if (reflectPressed && !this.prevReflectPressed && this.state.running && !this.state.paused) {
      audioSys.init();
      this.callbacks.onTriggerReflect?.();
    }
    this.prevReflectPressed = reflectPressed;

    // Y (3) or L1 (4): cycle Ultimate
    const cyclePressed = isButtonPressed(activePad, 3) || isButtonPressed(activePad, 4);
    if (cyclePressed && !this.prevCyclePressed && this.state.running && !this.state.paused) {
      audioSys.init();
      this.callbacks.onCycleUlt?.();
    }
    this.prevCyclePressed = cyclePressed;

    // Left Analog Stick (axes 0, 1) with deadzone + D-Pad (buttons 12-15)
    let rawX = activePad.axes[0] ?? 0;
    let rawY = activePad.axes[1] ?? 0;
    if (Math.abs(rawX) < GAMEPAD_DEADZONE) rawX = 0;
    if (Math.abs(rawY) < GAMEPAD_DEADZONE) rawY = 0;

    let dpadX = 0;
    let dpadY = 0;
    if (isButtonPressed(activePad, 14)) dpadX -= 1;
    if (isButtonPressed(activePad, 15)) dpadX += 1;
    if (isButtonPressed(activePad, 12)) dpadY -= 1;
    if (isButtonPressed(activePad, 13)) dpadY += 1;

    let moveX = Math.abs(rawX) > 0 ? rawX : dpadX;
    let moveY = Math.abs(rawY) > 0 ? rawY : dpadY;
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    this.lastGpMoveX = moveX;
    this.lastGpMoveY = moveY;
    return { moveX, moveY, connected: true };
  }

  /** Polls a second Bluetooth/USB controller (index 1) for 2P movement in local co-op */
  pollGamepad2(): GamepadMoveVector {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return { moveX: 0, moveY: 0, connected: false };
    }
    const pads = navigator.getGamepads();
    const activeList: Gamepad[] = [];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) activeList.push(p);
    }
    const p2Pad = activeList.length >= 2 ? activeList[1] : null;
    if (!p2Pad) {
      return { moveX: 0, moveY: 0, connected: false };
    }
    let rawX = p2Pad.axes[0] ?? 0;
    let rawY = p2Pad.axes[1] ?? 0;
    if (Math.abs(rawX) < GAMEPAD_DEADZONE) rawX = 0;
    if (Math.abs(rawY) < GAMEPAD_DEADZONE) rawY = 0;
    let dpadX = 0;
    let dpadY = 0;
    if (isButtonPressed(p2Pad, 14)) dpadX -= 1;
    if (isButtonPressed(p2Pad, 15)) dpadX += 1;
    if (isButtonPressed(p2Pad, 12)) dpadY -= 1;
    if (isButtonPressed(p2Pad, 13)) dpadY += 1;
    let moveX = Math.abs(rawX) > 0 ? rawX : dpadX;
    let moveY = Math.abs(rawY) > 0 ? rawY : dpadY;
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }
    return { moveX, moveY, connected: true };
  }

  getP2KeyboardIntent(): { x: number; y: number } {
    let dx = 0;
    let dy = 0;
    if (this.keys['KeyJ']) dx -= 1;
    if (this.keys['KeyL']) dx += 1;
    if (this.keys['KeyI']) dy -= 1;
    if (this.keys['KeyK']) dy += 1;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    return { x: dx, y: dy };
  }

  private getCanvasScale(): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      sx: CANVAS_W / Math.max(1, rect.width),
      sy: CANVAS_H / Math.max(1, rect.height),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' && this.state.running && !this.state.paused) {
        this.callbacks.onTriggerUlt();
      } else if (
        !e.repeat &&
        (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') &&
        this.state.running &&
        !this.state.paused
      ) {
        audioSys.init();
        this.callbacks.onTriggerReflect?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('gamepadconnected', (e) => {
      const ev = e as GamepadEvent;
      this.gamepadConnected = true;
      this.callbacks.onGamepadChange?.(true, ev.gamepad?.id || 'Bluetooth Controller');
    });

    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadConnected = false;
      this.prevUltPressed = false;
      this.prevReflectPressed = false;
      this.prevCyclePressed = false;
      this.prevPausePressed = false;
      this.lastGpMoveX = 0;
      this.lastGpMoveY = 0;
      this.callbacks.onGamepadChange?.(false, '');
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.state.running || this.state.paused) return;
        e.preventDefault();
        audioSys.init();
        const rect = this.canvas.getBoundingClientRect();
        const midX = rect.left + rect.width * 0.5;
        const isLocalCoop = this.state.coopActive && this.state.coopTrack === 'local';
        const offsetPx = Number.isFinite(saveSys.data.touchOffsetPx)
          ? Number(saveSys.data.touchOffsetPx)
          : 48;
        const { sx, sy } = this.getCanvasScale();

        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (isLocalCoop && t.clientX >= midX && this.touch2Id === null) {
            this.touch2Id = t.identifier;
            this.lastTouch2X = t.clientX;
            this.lastTouch2Y = t.clientY;
            if (offsetPx > 0) {
              this.state.player2.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, (t.clientX - rect.left) * sx)
              );
              this.state.player2.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, (t.clientY - rect.top) * sy - offsetPx)
              );
            }
          } else if (this.touchId === null) {
            this.touchId = t.identifier;
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
            if (offsetPx > 0) {
              this.state.player.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, (t.clientX - rect.left) * sx)
              );
              this.state.player.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, (t.clientY - rect.top) * sy - offsetPx)
              );
            }
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.state.running || this.state.paused) return;
        if (this.touchId === null && this.touch2Id === null) return;
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const { sx, sy } = this.getCanvasScale();
        const offsetPx = Number.isFinite(saveSys.data.touchOffsetPx)
          ? Number(saveSys.data.touchOffsetPx)
          : 48;
        const sens =
          (this.state.selectedShip === 'valkyrie' ? 1.22 : 1.12) *
          (1 + saveSys.getUpg('spd') * 0.025);

        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.touchId) {
            if (offsetPx > 0) {
              this.state.player.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, (t.clientX - rect.left) * sx)
              );
              this.state.player.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, (t.clientY - rect.top) * sy - offsetPx)
              );
            } else {
              this.state.player.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, this.state.player.x + (t.clientX - this.lastTouchX) * sx * sens)
              );
              this.state.player.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, this.state.player.y + (t.clientY - this.lastTouchY) * sy * sens)
              );
            }
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
          } else if (t.identifier === this.touch2Id) {
            if (offsetPx > 0) {
              this.state.player2.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, (t.clientX - rect.left) * sx)
              );
              this.state.player2.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, (t.clientY - rect.top) * sy - offsetPx)
              );
            } else {
              this.state.player2.x = Math.max(
                28,
                Math.min(CANVAS_W - 40, this.state.player2.x + (t.clientX - this.lastTouch2X) * sx * sens)
              );
              this.state.player2.y = Math.max(
                26,
                Math.min(CANVAS_H - 26, this.state.player2.y + (t.clientY - this.lastTouch2Y) * sy * sens)
              );
            }
            this.lastTouch2X = t.clientX;
            this.lastTouch2Y = t.clientY;
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('touchend', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === this.touchId) this.touchId = null;
        if (id === this.touch2Id) this.touch2Id = null;
      }
    });

    this.canvas.addEventListener('touchcancel', () => {
      this.touchId = null;
      this.touch2Id = null;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.state.running || this.state.paused) return;
      audioSys.init();
      this.mouseDown = true;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.mouseDown || !this.state.running || this.state.paused) return;
      const { sx, sy } = this.getCanvasScale();
      this.state.player.x = Math.max(
        28,
        Math.min(CANVAS_W - 40, this.state.player.x + (e.clientX - this.lastTouchX) * sx)
      );
      this.state.player.y = Math.max(
        26,
        Math.min(CANVAS_H - 26, this.state.player.y + (e.clientY - this.lastTouchY) * sy)
      );
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
    });

    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.resetPointer();
        this.callbacks.onAutoPause();
      }
    });

    window.addEventListener('blur', () => {
      this.resetPointer();
      this.callbacks.onAutoPause();
    });

    window.addEventListener('orientationchange', () => {
      this.resetPointer();
      this.lastViewportW = window.innerWidth;
      this.lastIsPortrait = window.innerHeight > window.innerWidth;
      this.callbacks.onOrientationPause?.();
    });

    window.addEventListener('resize', () => {
      const nowW = window.innerWidth;
      const nowPortrait = window.innerHeight > window.innerWidth;
      if (nowPortrait !== this.lastIsPortrait || Math.abs(nowW - this.lastViewportW) > 40) {
        this.lastViewportW = nowW;
        this.lastIsPortrait = nowPortrait;
        this.resetPointer();
        this.callbacks.onOrientationPause?.();
      }
    });
  }
}

export function bindInstantButton(id: string, handler: (el: HTMLElement) => void): void {
  const el = document.getElementById(id);
  if (!el) return;
  let lastFire = 0;
  const fire = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    if (now - lastFire < 180) return;
    lastFire = now;
    audioSys.init();
    handler(el);
  };
  el.addEventListener('touchstart', fire, { passive: false });
  el.addEventListener('mousedown', fire);
}
