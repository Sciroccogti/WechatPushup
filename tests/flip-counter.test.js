const test = require('node:test');
const assert = require('node:assert/strict');
const { createRuntime } = require('./helpers/runtime');
const { situpSignal } = require('./helpers/situp-signal');
const { PreferencesStore } = require('../miniprogram/services/preferences');
const { DEFAULT_OPTICAL } = require('../miniprogram/config/optical');

function startOptical() {
  const h = createRuntime({ trainingMedia: true });
  new PreferencesStore(h.wx).saveOptical({ ...DEFAULT_OPTICAL, darkRatio: 0.5, lightRatio: 0.75, alpha: 1 });
  const page = h.openPage('training', { exerciseId: 'push-up', mode: 'optical' });
  page.startCounting();
  page.onCameraReady();
  h.hold(200, 3500);
  return { h, page };
}

test('光学去程30%保持54度，撤回还原，完整往返才提交翻页与声音', () => {
  const { h, page } = startOptical();
  const color = page.data.feedbackColor;
  h.hold(120, 200);
  assert.deepEqual(structuredClone(page.data.flipSheets), [{ key: 0, angle: 54, from: 0, to: 1 }]);
  h.renderPatches.length = 0;
  h.hold(120, 1200);
  assert.ok(h.renderPatches.every(patch => !patch.flipSheets));
  assert.equal(page.data.flipSheets[0].angle, 54);
  assert.equal(page.data.count, 0);
  assert.equal(page.data.feedbackColor, color);
  assert.deepEqual(h.mediaCalls.plays, []);
  h.hold(200, 100);
  assert.equal(page.data.flipSheets.length, 0);
  h.hold(80, 700);
  assert.equal(page.data.flipSheets[0].angle, 90);
  h.hold(125, 300);
  assert.equal(page.data.flipSheets[0].angle, 135);
  h.hold(200, 600);
  const sheet = page.data.flipSheets[0];
  assert.ok(sheet.key > 0 && sheet.angle > 135);
  assert.equal(sheet.to, page.data.count);
  assert.equal(page.data.count, 1);
  assert.equal(h.mediaCalls.plays.length, 1);
  page.onUnload();
});

test('遮暗阈值前触屏补数，同一光学周期回程不再预翻或加数', () => {
  const { h, page } = startOptical();
  h.hold(120, 200);
  page.onTouchStart({ touches: [{}] });
  page.onTouchEnd({ touches: [] });
  const committed = page.data.flipSheets[0];
  assert.equal(committed.angle, 54);
  h.hold(80, 1100);
  h.hold(125, 200);
  h.hold(200, 600);
  assert.equal(page.data.flipSheets[0], committed);
  assert.equal(page.data.count, 1);
  h.hold(120, 100);
  assert.equal(page.data.flipSheets[0].from, 1);
  page.pauseCounting();
  assert.equal(page.data.flipSheets.length, 0);
  page.onUnload();
});

test('深蹲与仰卧起坐按信号往返翻页，后台清除半页', () => {
  for (const [id, mode] of [['squat', 'gyro'], ['sit-up', 'motion']]) {
    const h = createRuntime();
    const page = h.openPage('training', { exerciseId: id, mode });
    page.startCounting();
    if (mode === 'gyro') {
      const hold = (x, ms) => {
        for (let t = 0; t < ms; t += 20) { h.gyro({ x, y: 0, z: 0 }); h.advance(20); }
      };
      hold(0, 1400);
      hold(1, 600);
      hold(-1, 400);
    } else {
      const signal = situpSignal(h);
      signal.calibrate();
      signal.ramp(0, 60, 800);
      signal.hold(60, 300);
      signal.ramp(60, 20, 500);
    }
    const angles = h.renderPatches.flatMap(patch => (patch.flipSheets || []).map(sheet => sheet.angle));
    assert.ok(angles.some(angle => angle > 0 && angle < 90), mode);
    assert.ok(angles.some(angle => angle > 90 && angle < 180), mode);
    assert.equal(page.data.count, 0);
    page.onHide();
    assert.equal(page.data.flipSheets.length, 0);
    page.onShow();
    assert.equal(page.data.flipSheets.length, 0);
    page.onUnload();
  }
});

test('手动与计时从零度翻页，跨十进位和撤销显示正确', () => {
  for (const id of ['push-up', 'plank']) {
    const h = createRuntime();
    const page = h.openPage('training', { exerciseId: id });
    page.startCounting();
    for (let n = 1; n <= 10; n++) {
      if (id === 'plank') h.advance(1000);
      else page.manualAdd();
      const sheet = page.data.flipSheets[0];
      assert.deepEqual([sheet.from, sheet.to, sheet.angle], [n - 1, n, 0]);
      assert.ok(sheet.key > 0 && sheet.duration > 0);
    }
    if (id === 'push-up') {
      page.undoCount();
      assert.equal(page.data.count, 9);
      assert.equal(page.data.flipSheets.length, 0);
    }
    page.onUnload();
  }
});
