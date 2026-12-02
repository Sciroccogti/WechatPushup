const { GyroFSM } = require('../domain/gyro/fsm');
const ownership = require('./movement-owner');

class GyroSource {
  constructor(api, callbacks) { this.api = api; this.callbacks = callbacks; this.epoch = 0; }
  start(options) {
    this.stop();
    ownership.claim(this); this.rotationWanted = true;
    const required = ['startGyroscope', 'stopGyroscope', 'onGyroscopeChange', 'offGyroscopeChange'];
    if (!required.every((key) => typeof this.api[key] === 'function')) return this.fail('当前设备无法使用陀螺仪计数。');
    if (typeof this.api.canIUse === 'function' && !required.every((key) => this.api.canIUse(key))) return this.fail('当前微信版本无法使用陀螺仪计数。');
    try {
      if (typeof this.api.getDeviceInfo === 'function' && !['ios', 'android'].includes(this.api.getDeviceInfo().platform)) return this.fail('请在手机微信中使用陀螺仪计数。');
    } catch (_) { return this.fail('暂时无法使用陀螺仪计数。'); }
    const token = this.epoch; this.fsm = new GyroFSM(options); this.active = false;
    const valid = () => token === this.epoch && ownership.owns(this);
    this.listener = (raw) => {
      if (!valid() || !this.active) return;
      if (!raw || !['x', 'y', 'z'].every((axis) => Number.isFinite(raw[axis]))) return this.fail('无法读取陀螺仪数据。');
      this.lastFrameAt = Date.now();
      const result = this.fsm.feed(raw, this.lastFrameAt);
      this.callbacks.signal(result);
      if (!valid()) return;
      if (result.issue) return this.fail(result.issue);
      if (result.counted) this.callbacks.count(this.lastFrameAt, result.cycleStartedAt);
    };
    try {
      this.api.onGyroscopeChange(this.listener);
      this.timeout = setTimeout(() => { if (valid()) this.fail('陀螺仪启动超时。'); }, 3000);
      this.api.startGyroscope({ interval: 'game', success: () => {
        if (!valid()) { if (!ownership.needs('gyroscope')) this.api.stopGyroscope({ fail() {} }); return; }
        clearTimeout(this.timeout); this.active = true; this.lastFrameAt = Date.now();
        this.watchdog = setInterval(() => { if (valid() && Date.now() - this.lastFrameAt > 3000) this.fail('未收到陀螺仪信号。'); }, 250);
      }, fail: () => { if (valid()) this.fail('无法开启陀螺仪。'); } });
    } catch (_) { if (valid()) this.fail('无法开启陀螺仪。'); }
  }
  fail(message) { this.stop(); this.callbacks.fault(message); }
  configure(options) {
    if (!this.fsm || !ownership.owns(this)) return;
    const signal = this.fsm.configure(options);
    if (this.active) this.callbacks.signal(signal);
  }
  stop() {
    this.epoch += 1; this.active = false; this.rotationWanted = false; clearTimeout(this.timeout); clearInterval(this.watchdog);
    if (this.listener) { try { this.api.offGyroscopeChange(this.listener); } catch (_) {} this.listener = null; }
    if (ownership.owns(this)) { ownership.release(this); try { this.api.stopGyroscope({ fail() {} }); } catch (_) {} }
  }
}
module.exports = { GyroSource };
