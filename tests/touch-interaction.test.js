const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CounterManager } = require('../miniprogram/domain/counter/manager');
const { trainingFeedbackColor, touchFeedbackPoint, RIPPLE_DURATION_MS } = require('../miniprogram/utils/touch-feedback');
const { createRuntime } = require('./helpers/runtime');
const { PREFERENCES_KEY, PreferencesStore } = require('../miniprogram/services/preferences');
const { DEFAULT_OPTICAL } = require('../miniprogram/config/optical');
const { TrainingStore } = require('../miniprogram/services/training-store');
const { situpSignal } = require('./helpers/situp-signal');
const { trainingEvents } = require('./helpers/wxml-events');
const down = (x = 80, y = 240) => ({ touches: [{ clientX: x, clientY: y }] });
const up = { touches: [] };
const contrast = (foreground, background) => {
  const luminance = (color) => color.slice(1).match(/../g).reduce((sum, channel, index) => {
    const value = parseInt(channel, 16) / 255;
    const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};
const darker = (after, before) => contrast('#000000', after) < contrast('#000000', before);

test('触屏与各传感器在同源和跨源时均执行600ms间隔，长按与多点仍受限', () => {
  for (const sensor of ['optical', 'gyro', 'motion']) {
    const counter = new CounterManager(); counter.start(sensor);
    assert.equal(counter.addCount(sensor, 0), true);
    assert.equal(counter.addCount(sensor, 599), false);
    assert.equal(counter.touchStart(100, 1), false); counter.touchEnd(0);
    assert.equal(counter.touchStart(600, 1), true);
    assert.equal(counter.touchStart(2000, 1), false); // 按住仍不连加。
    assert.equal(counter.addCount(sensor, 1000), false);
    assert.equal(counter.addCount(sensor, 1200), true);
    assert.equal(counter.addCount(sensor, 1799), false);
    counter.touchEnd(0);
    assert.equal(counter.touchStart(2000, 2), false); counter.touchEnd(1);
    assert.equal(counter.touchStart(2100, 1), false); counter.touchEnd(0);
    assert.equal(counter.touchStart(2200, 1), true);
    assert.equal(counter.source, sensor); assert.equal(counter.getCount(), 4);
    assert.equal(counter.addCount(sensor === 'gyro' ? 'optical' : 'gyro', 3000), false);
  }
});

test('同一训练暂停恢复或清零时保留触屏间隔，600ms边界可再次计数', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  const tap = () => { page.onTouchStart(down()); page.onTouchEnd(up); };
  page.startCounting(); tap(); h.advance(100);
  page.pauseCounting(); page.startCounting(); tap();
  assert.equal(page.data.count, 1);
  h.advance(499); tap(); assert.equal(page.data.count, 1);
  h.advance(1); tap(); assert.equal(page.data.count, 2);
  page.resetCount(); tap(); assert.equal(page.data.count, 0);
  h.advance(600); tap(); assert.equal(page.data.count, 1);
  page.onUnload();
});

test('计划训练提前结束休息后，下一组仍受上一组末次有效触屏的间隔限制', () => {
  const h = createRuntime();
  new TrainingStore(h.wx).saveAssessment('push-up', 20, h.now());
  const page = h.openPage('training', { exerciseId: 'push-up', purpose: 'plan' });
  page.onTargetInput({ detail: { value: '1' } }); page.applyTarget();
  page.startCounting(); page.onTouchStart(down()); page.onTouchEnd(up);
  assert.equal(page.data.phase, 'rest');
  const rest = h.followRedirect(page);
  h.advance(100); rest.nextGroup();
  const next = h.followRedirect(rest);
  assert.equal(next.data.groupNumber, 2);
  next.onTouchStart(down()); next.onTouchEnd(up);
  assert.equal(next.data.count, 0);
  h.advance(500); next.onTouchStart(down()); next.onTouchEnd(up);
  assert.equal(next.data.count, 1);
  next.onUnload();
});

test('调低光学冷却后400ms的第二周期仍被训练计数器拦下，切到触屏保留时间窗', () => {
  const h = createRuntime();
  new PreferencesStore(h.wx).saveOptical({ ...DEFAULT_OPTICAL, alpha: 1, cooldownMs: 300, minDarkMs: 100, minLightMs: 100 });
  const page = h.openPage('training', { exerciseId: 'push-up', mode: 'optical' });
  page.startCounting(); page.onCameraReady(); h.hold(160, 3500);
  const cycle = () => { h.hold(30, 200); h.hold(160, 200); };
  cycle(); assert.equal(page.data.count, 1);
  cycle(); assert.equal(page.data.optical.testCount, 2); assert.equal(page.data.count, 1);
  page.selectTouch(); page.onTouchStart(down()); page.onTouchEnd(up);
  assert.equal(page.data.count, 1);
  h.advance(100); page.onTouchStart(down()); page.onTouchEnd(up);
  assert.equal(page.data.count, 2);
  page.onUnload();
});

test('光学遮挡中的触屏计数不会停止相机，超过600ms后该周期的恢复事件仍不重复加数', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  page.startOptical(); page.onCameraReady(); h.hold(160, 3500); h.hold(30, 800);
  assert.equal(page._fsm.state, 'DARK');
  page.onTouchStart(down()); page.onTouchEnd(up);
  assert.equal(page.data.count, 1); assert.equal(page.data.selectedMode, 'optical'); assert.equal(page.data.optical.mounted, true);
  h.hold(30, 1200); h.hold(160, 1500);
  assert.equal(page.data.count, 1); assert.equal(page.data.optical.testCount, 1); assert.equal(h.calls.stop, 0);
  h.hold(30, 900); h.hold(160, 1500);
  assert.equal(page.data.count, 2); assert.ok(page._session.modes.includes('touch')); assert.ok(page._session.modes.includes('optical'));
  page.onUnload(); assert.equal(h.timers.size, 0);
});

test('深蹲的陀螺仪周期中可触屏补数，回程不会重复计数', () => {
  for (const id of ['squat']) {
    const h = createRuntime(); const page = h.openPage('training', { exerciseId: id });
    page.startGyro();
    const hold = (x, milliseconds) => { for (let at = 0; at < milliseconds; at += 20) { h.gyro({ x, y: 0, z: 0 }); h.advance(20); } };
    hold(0, 1400); hold(1, 700); assert.equal(page._gyro.fsm.state, 'OUT');
    page.onTouchStart(down()); page.onTouchEnd(up); assert.equal(page.data.count, 1);
    hold(0, 200); hold(-1, 700); hold(0, 800);
    assert.equal(page.data.count, 1); assert.equal(page.data.selectedMode, 'gyro'); assert.equal(h.gyroListeners.size, 1);
    hold(1, 700); hold(0, 200); hold(-1, 700); hold(0, 800);
    assert.equal(page.data.count, 2); assert.equal(h.calls.camera, 0);
    page.onUnload(); assert.equal(h.timers.size, 0);
  }
});

test('陀螺仪尚在确认候选动作时的补点和后来完成的同一周期合并', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'squat', mode: 'gyro' });
  const hold = (x, ms) => { for (let at = 0; at < ms; at += 20) { h.gyro({ x, y: 0, z: 0 }); h.advance(20); } };
  page.startCounting(); hold(0, 1400); hold(1, 60);
  assert.equal(page._gyro.fsm.state, 'READY'); assert.ok(page._gyro.fsm.candidate);
  page.onTouchStart(down()); page.onTouchEnd(up);
  hold(1, 640); hold(0, 200); hold(-1, 700); hold(0, 800);
  assert.equal(page.data.count, 1);
  hold(1, 700); hold(0, 200); hold(-1, 700); hold(0, 800);
  assert.equal(page.data.count, 2);
  page.onUnload();
});

test('三项触屏使用实际落点涟漪，整页背景换同色系色彩，长按与被忽略触摸不产生成功反馈', () => {
  for (const id of ['push-up', 'sit-up', 'squat']) {
    const h = createRuntime(); const page = h.openPage('training', { exerciseId: id });
    page.startCounting(); page.onTouchStart(down(36, 88));
    const first = page.data.touchRipples[0];
    const firstColor = page.data.feedbackColor;
    assert.equal(first.x, '36px'); assert.equal(first.y, '88px');
    assert.equal(page.data.count, 1); assert.ok(darker(firstColor, trainingFeedbackColor()));
    h.advance(RIPPLE_DURATION_MS - 1); assert.equal(page.data.touchRipples.length, 1, '水波在慢速扩散期间保持');
    h.advance(1); page.onTouchStart(down(150, 360)); assert.equal(page.data.count, 1); assert.equal(page.data.touchRipples.length, 0);
    page.onTouchEnd(up); page.onTouchStart(down(150, 360));
    assert.equal(page.data.count, 2); assert.ok(darker(page.data.feedbackColor, firstColor));
    const before = page.data.count; page.onControlTouchStart(down()); assert.equal(page.data.count, before);
    page.pauseCounting(); assert.equal(page.data.touchRipples.length, 0);
    page.onTouchEnd(up); page.onTouchStart(down()); assert.equal(page.data.count, before); assert.equal(page.data.touchRipples.length, 0);
    page.onUnload(); assert.equal(h.timers.size, 0);
  }
});

test('手指从大触区移动到控件再松开，不会锁住下一次触屏', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  page.startCounting(); page.onTouchStart(down());
  page.onTouchEnd({ type: 'touchend', touches: [] }); h.advance(800);
  page.onTouchStart(down()); assert.equal(page.data.count, 2); page.onTouchCancel();
  page.onUnload(); assert.equal(h.timers.size, 0);
});

test('平板大区域可开始/继续计时，触屏反馈不清零/暂停时间，后台释放动画定时器', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'plank' });
  page.onTouchStart(down(100, 180)); assert.equal(page.data.phase, 'running'); assert.equal(page.data.touchRipples[0].x, '100px');
  page.onTouchEnd(up); h.advance(1500);
  const firstColor = page.data.feedbackColor;
  page.onTouchStart(down(200, 300)); assert.equal(page.data.count, 1); assert.equal(page.data.phase, 'running');
  assert.equal(page.data.feedbackColor, firstColor, '计时触屏只播放水波');
  page.onTouchEnd(up); h.advance(1000); assert.equal(page.data.count, 2);
  page.pauseCounting(); h.advance(10000); assert.equal(page.data.count, 2);
  page.onControlTouchStart(down(40, 400)); page.startCounting({ detail: { x: 40, y: 900 } });
  assert.equal(page.data.touchRipples[0].y, '400px'); // 滚动后的控件tap坐标不用于视口涟漪。
  h.advance(1000); assert.equal(page.data.count, 3);
  page.onHide(); assert.equal(h.timers.size, 0);
  page.onShow(); assert.equal(page.data.touchRipples.length, 0); assert.equal(page.data.phase, 'paused');
  page.onUnload(); assert.equal(h.timers.size, 0); assert.equal(h.calls.camera, 0); assert.equal(h.calls.gyroStart, 0);
});

test('执行页排序保留所选项目；工作时禁止换项，暂停后直接换项保存旧结果', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  const prefs = h.storage.get(PREFERENCES_KEY); prefs.usageMs.squat = 60000; h.storage.set(PREFERENCES_KEY, prefs);
  page.onSortChange({ detail: { value: 0 } }); assert.equal(page.data.exercises[0].id, 'squat'); assert.equal(page.data.exerciseNames[page.data.exerciseIndex], '俯卧撑');
  page.startCounting(); page.manualAdd(); h.advance(1000);
  page.onExerciseChange({ detail: { value: 0 } }); assert.equal(h.redirects.length, 0); assert.equal(page.data.exercise.id, 'push-up');
  page.pauseCounting(); const oldSession = page._session.id;
  page.onExerciseChange({ detail: { value: 0 } });
  const next = h.followRedirect(page); assert.equal(next.data.exercise.id, 'squat'); assert.equal(next.data.purpose, 'free');
  const result = new TrainingStore(h.wx).result(oldSession); assert.equal(result.actual, 1); assert.equal(result.aborted, true);
  next.onUnload(); assert.equal(h.timers.size, 0);
});

test('空项目入口可以就地选择；无坐标时水波使用视口中心', () => {
  const h = createRuntime(); const page = h.openPage('training');
  assert.equal(page.data.exercise, null); assert.equal(page.data.exerciseNames.length, 4);
  page.onExerciseChange({ detail: { value: 3 } }); const next = h.followRedirect(page); assert.equal(next.data.exercise.id, 'plank'); next.onUnload();
  assert.deepEqual(touchFeedbackPoint(null), { x: '50vw', y: '50vh' });
});

test('训练大区域绑定根触摸事件，控件与相机/隐私用mark标记排除而不阻断按钮事件', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/training/index.wxml'), 'utf8');
  assert.ok(markup.includes('bindtouchstart="onTouchStart"'));
  const stack = []; let controls = 0;
  for (const [, closing, tag, attributes] of markup.matchAll(/<(\/?)([\w-]+)\b([^>]*?)>/g)) {
    if (closing) { assert.equal(stack.pop().tag, tag); continue; }
    const protectedTags = ['button', 'picker', 'navigator', 'input'];
    if (protectedTags.includes(tag) || (tag === 'template' && /is="optical-(panel|privacy)"/.test(attributes))) {
      controls += 1;
      assert.ok(stack.some((node) => node.attributes.includes('mark:control="{{true}}"')), tag + ' must be excluded from counting');
      assert.equal(stack.some((node) => /catch:?touch(?:start|end|cancel)=/.test(node.attributes)), false, tag + ' must receive a complete native touch/tap sequence');
    }
    if (!attributes.trimEnd().endsWith('/')) stack.push({ tag, attributes });
  }
  assert.equal(stack.length, 0); assert.ok(controls > 10);
  const styles = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/training/index.wxss'), 'utf8');
  assert.ok(styles.includes('min-height: 60vh')); assert.ok(styles.includes('pointer-events: none')); assert.ok(styles.includes('12vmax')); assert.ok(styles.includes('overflow: hidden')); assert.equal(styles.includes('300vmax'), false);
});

test('光学/陀螺仪/融合传感器每次有效加数立即换整页背景，校准和被去重周期不重复反馈', () => {
  for (const [id, mode] of [['push-up', 'optical'], ['squat', 'gyro'], ['sit-up', 'motion']]) {
    const h = createRuntime(); const page = h.openPage('training', { exerciseId: id, mode });
    const original = page.data.feedbackColor;
    page.startCounting();
    let cycle;
    if (mode === 'optical') {
      page.onCameraReady(); h.hold(160, 3500);
      cycle = () => { h.hold(30, 900); h.hold(160, 1500); };
    } else if (mode === 'gyro') {
      const hold = (x, ms) => { for (let at = 0; at < ms; at += 20) { h.gyro({ x, y: 0, z: 0 }); h.advance(20); } };
      hold(0, 1400);
      cycle = () => { hold(1, 700); hold(0, 200); hold(-1, 700); hold(0, 800); };
    } else {
      const signal = situpSignal(h); signal.calibrate(); cycle = signal.cycle;
    }
    assert.equal(page.data.feedbackColor, original, '校准不触发成功反馈');
    assert.equal(page.data.touchRipples.length, 0);
    h.renderPatches.length = 0; cycle();
    assert.equal(page.data.count, 1, mode);
    assert.ok(darker(page.data.feedbackColor, original));
    const flashes = h.renderPatches.filter((patch) => patch.feedbackColor);
    assert.equal(flashes.length, 1, '一次加数只触发一次整页变色');
    assert.equal(flashes[0].touchRipples[0].x, '50vw'); assert.equal(flashes[0].touchRipples[0].y, '50vh');
    const first = page.data.feedbackColor; cycle(); assert.equal(page.data.count, 2); assert.ok(darker(page.data.feedbackColor, first));
    h.advance(600); page.onTouchStart(down(25, 200)); page.onTouchEnd(up);
    const touched = page.data.feedbackColor; assert.equal(page.data.count, 3);
    page._acceptCount(mode, h.now() + 100); assert.equal(page.data.count, 3); assert.equal(page.data.feedbackColor, touched);
    page.onHide(); assert.equal(h.timers.size, 0); page.onUnload();
  }
});

test('手动+1使用控件触摸落点，快速连续加数每次立即换色；旧动画定时器不会清除新水波', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  const events = trainingEvents(page); events.tapButton('startCounting', h);
  const initial = page.data.feedbackColor;
  events.tapButton('manualAdd', h);
  assert.equal(page.data.count, 1); assert.ok(darker(page.data.feedbackColor, initial));
  const firstColor = page.data.feedbackColor;
  const first = page.data.touchRipples[0]; assert.equal(first.x, '100px'); assert.equal(first.y, '450px');
  h.advance(600); page.manualAdd();
  const second = page.data.touchRipples[0]; assert.equal(page.data.count, 2); assert.ok(darker(page.data.feedbackColor, firstColor));
  assert.ok(second.id > first.id); assert.equal(second.durationMs, RIPPLE_DURATION_MS);
  h.advance(RIPPLE_DURATION_MS - 600); assert.equal(page.data.touchRipples[0].id, second.id, '旧一轮到期不清新水波');
  const color = page.data.feedbackColor;
  h.advance(600); assert.equal(page.data.touchRipples.length, 0); assert.equal(page.data.feedbackColor, color, '动画结束保留最新背景');
  page.undoCount(); assert.equal(page.data.count, 1); assert.equal(page.data.feedbackColor, color);
  page.resetCount(); assert.equal(page.data.count, 0); assert.equal(page.data.feedbackColor, color);
  page.manualAdd(); assert.ok(darker(page.data.feedbackColor, color), '清零后再次加数仍继续加深');
  page.pauseCounting(); const writes = h.renderPatches.length; h.advance(5000); assert.equal(h.renderPatches.length, writes);
  page.onUnload(); assert.equal(h.timers.size, 0);
});

test('平板计时每增加一秒更新背景，刷新/暂停/后台恢复不额外变色或改变计时', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'plank' });
  page.startCounting(); const started = page.data.feedbackColor;
  h.advance(750); assert.equal(page.data.count, 0); assert.equal(page.data.feedbackColor, started);
  h.advance(250); assert.equal(page.data.count, 1); const first = page.data.feedbackColor; assert.ok(darker(first, started));
  page._syncSession(); assert.equal(page.data.feedbackColor, first, '重复刷新不重播');
  h.advance(1000); assert.equal(page.data.count, 2); const second = page.data.feedbackColor; assert.ok(darker(second, first));
  page.pauseCounting(); assert.equal(h.timers.size, 0); h.advance(10000);
  assert.equal(page.data.count, 2); assert.equal(page.data.feedbackColor, second);
  page.startCounting(); const resumed = page.data.feedbackColor; page.onHide(); assert.equal(h.timers.size, 0);
  page.onShow(); assert.equal(page.data.feedbackColor, resumed); assert.equal(page.data.touchRipples.length, 0); assert.equal(page.data.count, 2);
  page.onUnload(); assert.equal(h.timers.size, 0);
});

test('自由训练每10次走完一种颜色，色轮转完后循环，每色最深档保留文字对比度', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  page.startCounting();
  const deepest = ['#194886', '#50368d', '#842c6c', '#8d3431', '#93450f', '#755812', '#24623b', '#1e6570'];
  let first;
  for (let count = 1; count <= 81; count += 1) {
    const previous = page.data.feedbackColor;
    page.manualAdd();
    const color = page.data.feedbackColor;
    if (count === 1) first = color;
    if (count > 1 && count % 10 === 1) assert.ok(darker(previous, color), '换色从浅色开始');
    else assert.ok(darker(color, previous), `第 ${count} 次须加深`);
    assert.ok(contrast(page.data.feedbackTextColor, color) >= 4.5, `第 ${count} 次文字对比度不足`);
    if (count % 10 === 0) {
      assert.equal(color, deepest[count / 10 - 1]);
      assert.equal(page.data.feedbackTextColor, '#ffffff');
    }
  }
  assert.equal(page.data.count, 81);
  assert.equal(page.data.feedbackColor, first);
  assert.notEqual(trainingFeedbackColor(3599, 3600), deepest[0], '长目标在最后一次前也不到最深色');
  assert.equal(trainingFeedbackColor(3600, 3600), deepest[0]);
  page.onUnload(); assert.equal(h.timers.size, 0);
});

test('慢水波期间后台/卸载清理回调', () => {
  const h = createRuntime(); const page = h.openPage('training', { exerciseId: 'push-up' });
  page.startCounting(); page.onTouchStart(down()); page.onTouchEnd(up); h.advance(700);
  assert.equal(page.data.touchRipples.length, 1); const current = page.data.feedbackColor;
  page.onHide(); const patches = h.renderPatches.length; h.advance(3000); assert.equal(h.renderPatches.length, patches);
  page.onShow(); assert.equal(page.data.feedbackColor, current); assert.equal(page.data.touchRipples.length, 0);
  page.startCounting(); page.manualAdd(); page.onUnload(); assert.equal(h.timers.size, 0);
  page.setData = () => assert.fail('卸载后不能更新动画'); h.advance(3000);
});

test('暂停补齐计时秒数不留下动画', () => {
  const h = createRuntime(); const timed = h.openPage('training', { exerciseId: 'plank' });
  timed.startCounting(); const before = timed.data.feedbackColor;
  timed._stopTicker(); h.advance(1100); timed.pauseCounting();
  assert.equal(timed.data.count, 1); assert.equal(timed.data.phase, 'paused');
  assert.equal(timed.data.feedbackColor, before); assert.equal(h.timers.size, 0); timed.onUnload();
});

test('计划训练按当前组目标加深，超过10次也在同一色至达标，下组使用下一色', () => {
  const p = createRuntime(); new TrainingStore(p.wx).saveAssessment('push-up', 10, p.now());
  const training = p.openPage('training', { exerciseId: 'push-up', purpose: 'plan' });
  training.onTargetInput({ detail: { value: '1' } }); training.applyTarget(); training.startCounting();
  const initial = training.data.feedbackColor; training.onTouchStart(down(30, 60));
  assert.equal(training.data.count, 1); assert.equal(training.data.phase, 'rest');
  const last = training.data.feedbackColor;
  assert.ok(darker(last, initial)); assert.equal(last, '#194886'); assert.equal(training.data.touchRipples[0].id, 1);
  assert.equal(training.data.feedbackTextColor, '#ffffff');
  const rest = p.followRedirect(training); assert.equal(rest.data.touchRipples.length, 0);
  rest.nextGroup(); const next = p.followRedirect(rest);
  assert.equal(next.data.feedbackColor, '#f1eaff'); assert.equal(next.data.touchRipples.length, 0);
  assert.equal(next.data.feedbackTextColor, '#182e49');
  next.onTargetInput({ detail: { value: '12' } }); next.applyTarget();
  for (let count = 1; count <= 12; count += 1) {
    const previous = next.data.feedbackColor;
    next.manualAdd();
    assert.ok(darker(next.data.feedbackColor, previous));
    if (count < 12) assert.notEqual(next.data.feedbackColor, '#50368d');
  }
  assert.equal(next.data.feedbackColor, '#50368d'); assert.equal(next.data.phase, 'rest');
  next.onUnload(); assert.equal(p.timers.size, 0);
});

test('计划平板改用秒数计算背景，到目标秒数才显示最深色', () => {
  const h = createRuntime(); new TrainingStore(h.wx).saveAssessment('plank', 10, h.now());
  const page = h.openPage('training', { exerciseId: 'plank', purpose: 'plan' });
  page.onTargetInput({ detail: { value: '4' } }); page.applyTarget(); page.startCounting();
  const start = page.data.feedbackColor;
  h.advance(3000);
  assert.equal(page.data.count, 3); assert.ok(darker(page.data.feedbackColor, start));
  assert.notEqual(page.data.feedbackColor, '#194886');
  h.advance(1000);
  assert.equal(page.data.count, 4); assert.equal(page.data.feedbackColor, '#194886'); assert.equal(page.data.phase, 'rest');
  page.onUnload(); assert.equal(h.timers.size, 0);
});
