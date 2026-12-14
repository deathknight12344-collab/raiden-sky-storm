import { CANVAS_H, CANVAS_W } from '../config/constants';
import type { GameState } from '../game/gameState';
import { audioSys } from './audioSystem';
import { saveSys } from './saveSystem';

export interface InputCallbacks {
  onTriggerUlt: () => void;
  onAutoPause: () => void;
}

export class InputSystem {
  readonly keys: Record<string, boolean> = {};
  private touchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private mouseDown = false;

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
    this.mouseDown = false;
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
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.state.running || this.state.paused) return;
        e.preventDefault();
        audioSys.init();
        if (this.touchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          this.touchId = t.identifier;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.state.running || this.state.paused || this.touchId === null) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.touchId) {
            const { sx, sy } = this.getCanvasScale();
            const sens =
              (this.state.selectedShip === 'valkyrie' ? 1.22 : 1.12) *
              (1 + saveSys.getUpg('spd') * 0.025);
            this.state.player.x = Math.max(
              28,
              Math.min(CANVAS_W - 40, this.state.player.x + (t.clientX - this.lastTouchX) * sx * sens)
            );
            this.state.player.y = Math.max(
              26,
              Math.min(CANVAS_H - 26, this.state.player.y + (t.clientY - this.lastTouchY) * sy * sens)
            );
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('touchend', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.touchId) {
          this.touchId = null;
        }
      }
    });

    this.canvas.addEventListener('touchcancel', () => {
      this.touchId = null;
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
