// The dose fuse: every dose burns for FUSE_SECONDS (or the difficulty's own length). The countdown pauses while an overlay is open
// and can be pinned to a fixed value for the screenshot scenes.

import { FUSE_SECONDS } from './scoring.js';

// The fuse is ticked ten times a second. If the page stalls or the browser throttles timers, never
// burn more than this per tick, so time the player could not see never counts against them.
const MAX_STEP_MS = 250;

export class Fuse {
  constructor() {
    this.total = FUSE_SECONDS * 1000;
    this.left = this.total;
    this.running = false;
    this.last = 0;
  }

  /** Light a fresh fuse for a new dose (`seconds` long; the last length if omitted). */
  reset(seconds) {
    if (seconds) this.total = seconds * 1000;
    this.left = this.total;
    this.last = performance.now();
  }

  start() { this.running = true; this.last = performance.now(); }
  stop() { this.running = false; }

  /** Pin the fuse at `seconds` left (screenshots). */
  pin(seconds) { this.running = false; this.left = seconds * 1000; }

  /** Advance the clock; returns true once when the fuse burns out. */
  tick(now = performance.now()) {
    if (!this.running) return false;
    this.left = Math.max(0, this.left - Math.min(MAX_STEP_MS, Math.max(0, now - this.last)));
    this.last = now;
    return this.left === 0;
  }

  get seconds() { return Math.ceil(this.left / 1000); }
  get fraction() { return this.left / this.total; }
}
