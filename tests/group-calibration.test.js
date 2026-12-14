const test = require('node:test');
const assert = require('node:assert/strict');
const { createRuntime } = require('./helpers/runtime');
const { TrainingStore } = require('../miniprogram/services/training-store');
const { situpSignal } = require('./helpers/situp-signal');

for (const [id, mode] of [['push-up', 'optical'], ['squat', 'gyro'], ['sit-up', 'motion']]) {
  test(id + ' 首组校准，次组预览目标并沿用基准完成一个传感器周期', () => {
    const h = createRuntime();
    new TrainingStore(h.wx).saveAssessment(id, 20, h.now());
    const first = h.openPage('training', { exerciseId: id, mode, purpose: 'plan' });
    first.onTargetInput({ detail: { value: '1' } }); first.applyTarget();
    first.startCounting(); first.skipCalibration();
    assert.equal(first.data.phase, 'calibrating');
    const gyro = (x, ms) => {
      for (let t = 0; t < ms; t += 20) { h.gyro({ x, y: 0, z: 0 }); h.advance(20); }
    };
    const motion = situpSignal(h);
    if (mode === 'optical') { first.onCameraReady(); h.hold(160, 3500); }
    else if (mode === 'gyro') gyro(0, 1400);
    else motion.calibrate();
    assert.equal(first.data.phase, 'running');
    first.manualAdd();
    const rest = h.followRedirect(first);
    rest.nextGroup();
    const next = h.followRedirect(rest);
    assert.equal(next.data.phase, 'calibrating');
    assert.equal(next.data.groupNumber, 2);
    assert.equal(next.data.target, next._session.groups[1].target);
    assert.equal(next.data.count, 0);
    assert.equal(next.data.reuseAvailable, true);
    next.skipCalibration();
    if (mode === 'optical') { next.onCameraReady(); h.hold(160, 100); }
    else if (mode === 'gyro') gyro(0, 20);
    else motion.hold(0, 20);
    assert.equal(next.data.phase, 'running');
    assert.equal(next._session.index, 1);
    if (mode === 'optical') { h.hold(30, 900); h.hold(160, 1200); }
    else if (mode === 'gyro') { gyro(1, 700); gyro(0, 200); gyro(-1, 700); gyro(0, 800); }
    else motion.cycle();
    assert.equal(next.data.count, 1);
    next.onUnload();
  });
}
