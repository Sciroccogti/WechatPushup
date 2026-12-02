const SOURCES = ['touch', 'optical', 'gyro', 'motion'];
const COUNT_INTERVAL_MS = 600;

class CounterManager {
  constructor() {
    this.reset();
  }
  start(source) {
    if (!SOURCES.includes(source)) throw new Error('INVALID_COUNT_SOURCE');
    this.source = source;
    this.running = true;
    this.held = false;
  }
  pause() { this.running = false; this.held = false; }
  resume() { if (this.source) this.running = true; }
  stop() { this.pause(); this.source = null; }
  reset() { this.count = 0; this.running = false; this.source = null; this.lastAt = -Infinity; this.lastTouchAt = -Infinity; this.held = false; }
  addCount(source, at, cycleStartedAt) {
    if (!this.running || !Number.isFinite(at)) return false;
    if (source !== 'manual') {
      if (source !== 'touch' && source !== this.source) return false;
      if (at - this.lastAt < COUNT_INTERVAL_MS) return false;
      if (source !== 'touch' && Number.isFinite(cycleStartedAt) && this.lastTouchAt >= cycleStartedAt) return false;
    }
    this.count += 1;
    if (source !== 'manual') this.lastAt = at;
    if (source === 'touch') this.lastTouchAt = at;
    return true;
  }
  undoCount() { this.count = Math.max(0, this.count - 1); return this.count; }
  getCount() { return this.count; }
  touchStart(at, contacts) {
    if (!this.running || !this.source || this.held) return false;
    this.held = true;
    if (contacts !== 1) return false;
    return this.addCount('touch', at);
  }
  touchEnd(remaining) { if (!remaining) this.held = false; }
}

module.exports = { CounterManager };
