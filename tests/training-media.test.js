const test = require('node:test');
const assert = require('node:assert/strict');
const { createRuntime } = require('./helpers/runtime');
const { trainingEvents } = require('./helpers/wxml-events');
const { TrainingStore } = require('../miniprogram/services/training-store');

const screenStates = (runtime) => runtime.mediaCalls.screen.map((request) => request.keepScreenOn);

test('训练开始后常亮，每次有效加数播放离线提示音，暂停和后台时释放', () => {
  const h = createRuntime({ trainingMedia: true });
  const page = h.openPage('training', { exerciseId: 'push-up' });
  const events = trainingEvents(page);
  assert.deepEqual(screenStates(h), []);
  events.tapButton('startCounting', h);
  assert.deepEqual(screenStates(h), [true]);
  assert.equal(h.mediaCalls.plays.length, 0);
  events.surfaceTouch();
  events.surfaceTouch();
  assert.equal(page.data.count, 1);
  assert.deepEqual(h.mediaCalls.plays, ['wxfile://usr/training-count.mp3']);
  assert.equal(h.mediaCalls.fileWrites.length, 1);
  assert.ok(h.mediaCalls.fileWrites[0].bytes.length > 0);
  assert.equal(h.mediaCalls.audioOptions[0].obeyMuteSwitch, false);

  events.tapButton('undoCount', h);
  assert.equal(h.mediaCalls.plays.length, 1);
  events.tapButton('manualAdd', h);
  assert.equal(h.mediaCalls.plays.length, 2);
  assert.equal(h.mediaCalls.players.length, 1);
  events.tapButton('pauseCounting', h);
  assert.deepEqual(screenStates(h), [true, false]);
  assert.equal(h.mediaCalls.players[0].destroyed, true);
  events.tapButton('startCounting', h);
  page.onHide();
  page.onUnload();
  assert.deepEqual(screenStates(h), [true, false, true, false]);
  assert.equal(h.mediaCalls.plays.length, 2);
  assert.equal(h.mediaCalls.players[1].destroyed, true);
});

test('校准后传感器入账才播放提示音，组间休息常亮并让达标音播完', () => {
  const h = createRuntime({ trainingMedia: true });
  new TrainingStore(h.wx).saveAssessment('push-up', 20, h.now());
  const page = h.openPage('training', { exerciseId: 'push-up', purpose: 'plan', mode: 'optical' });
  page.onTargetInput({ detail: { value: '1' } });
  page.applyTarget();
  page.startCounting();
  assert.equal(page.data.phase, 'calibrating');
  assert.deepEqual(screenStates(h), [true]);
  page.onCameraReady();
  h.hold(160, 3500);
  assert.equal(h.mediaCalls.plays.length, 0);
  h.hold(30, 900);
  for (let index = 0; index < 15 && !h.redirects.length; index += 1) {
    h.emit(160);
    if (!h.redirects.length) h.advance(100);
  }
  assert.equal(page.data.count, 1);
  assert.match(h.redirects.at(-1), /pages\/rest\//);
  assert.equal(h.mediaCalls.plays.length, 1);

  const rest = h.followRedirect(page);
  assert.equal(rest.data.phase, 'rest');
  assert.equal(screenStates(h).at(-1), true);
  assert.equal(h.mediaCalls.players[0].destroyed, false);
  h.advance(200);
  assert.equal(h.mediaCalls.players[0].destroyed, true);
  rest.onUnload();
  assert.equal(screenStates(h).at(-1), false);
  assert.equal(h.timers.size, 0);
});

test('开启常亮的回调迟到时仍可取消，平板仅在秒数增加时播放提示音', () => {
  const h = createRuntime({ trainingMedia: true, delayScreen: true });
  const page = h.openPage('training', { exerciseId: 'plank' });
  const events = trainingEvents(page);
  events.tapButton('startCounting', h);
  events.surfaceTouch();
  assert.equal(h.mediaCalls.plays.length, 0);
  h.advance(1000);
  assert.equal(page.data.count, 1);
  assert.equal(h.mediaCalls.plays.length, 1);
  page.onHide();
  assert.deepEqual(screenStates(h), [true]);
  h.mediaCalls.screen[0].success();
  assert.deepEqual(screenStates(h), [true, false]);
  h.mediaCalls.screen[1].success();
  assert.equal(h.mediaCalls.players[0].destroyed, true);
  page.onUnload();
  assert.equal(h.timers.size, 0);
});

test('音频播放报错时保留计数，下一次可创建播放器重试', () => {
  const h = createRuntime({ trainingMedia: true });
  const page = h.openPage('training', { exerciseId: 'squat' });
  page.startCounting();
  const first = h.mediaCalls.players[0];
  first.play = () => first.errorListener();
  page.manualAdd();
  assert.equal(page.data.count, 1);
  assert.equal(first.destroyed, true);
  page.manualAdd();
  assert.equal(page.data.count, 2);
  assert.equal(h.mediaCalls.players.length, 2);
  assert.equal(h.mediaCalls.plays.length, 1);
  page.onUnload();
});

test('休息倒计时在暂停与延长后按新截止时间响一次，提前结束休息时安静', () => {
  const h = createRuntime({ trainingMedia: true });
  new TrainingStore(h.wx).saveAssessment('push-up', 20, h.now());
  const page = h.openPage('training', { exerciseId: 'push-up', purpose: 'plan' });
  page.onTargetInput({ detail: { value: '1' } });
  page.applyTarget();
  page.startCounting();
  page.manualAdd();

  let rest = h.followRedirect(page);
  h.advance(1000);
  const remaining = rest.data.restSeconds;
  rest.pauseCounting();
  h.advance(remaining * 1000);
  assert.equal(h.mediaCalls.plays.length, 1);
  rest.resumeRest();
  rest.extendRest();
  h.advance((remaining + 29) * 1000);
  assert.equal(rest.data.phase, 'rest');
  assert.equal(h.mediaCalls.plays.length, 1);
  h.advance(1000);
  assert.equal(rest.data.phase, 'ready');
  assert.deepEqual(h.mediaCalls.plays, ['wxfile://usr/training-count.mp3', 'wxfile://usr/training-rest-end.mp3']);
  h.advance(2000);
  assert.equal(h.mediaCalls.plays.length, 2);

  rest.nextGroup();
  const next = h.followRedirect(rest);
  for (let count = 0; count < next.data.target; count += 1) next.manualAdd();
  rest = h.followRedirect(next);
  const beforeEndRest = h.mediaCalls.plays.length;
  rest.endRest();
  assert.equal(rest.data.phase, 'ready');
  h.advance(1000);
  assert.equal(h.mediaCalls.plays.length, beforeEndRest);
  rest.onUnload();
  assert.equal(h.timers.size, 0);
});

test('平板支撑每组到时播放完成音并跨页播完，中间秒数只响计数音', () => {
  const h = createRuntime({ trainingMedia: true });
  new TrainingStore(h.wx).saveAssessment('plank', 20, h.now());
  let page = h.openPage('training', { exerciseId: 'plank', purpose: 'plan' });
  page.onTargetInput({ detail: { value: '2' } });
  page.applyTarget();
  page.startCounting();
  const groupCount = page.data.groupCount;

  for (let group = 1; group <= groupCount; group += 1) {
    const target = page.data.target;
    const before = h.mediaCalls.plays.length;
    h.advance((target - 1) * 1000);
    assert.equal(page.data.phase, 'running');
    assert.equal(h.mediaCalls.plays.length, before + target - 1);
    assert.equal(h.mediaCalls.plays.at(-1), 'wxfile://usr/training-count.mp3');
    h.advance(1000);
    assert.equal(h.mediaCalls.plays.length, before + target);
    assert.equal(h.mediaCalls.plays.at(-1), 'wxfile://usr/training-training-end.mp3');
    assert.equal(page.data.phase, group === groupCount ? 'finished' : 'rest');

    const player = h.mediaCalls.players.at(-1);
    const nextPage = h.followRedirect(page);
    assert.equal(player.destroyed, false);
    h.advance(350);
    assert.equal(player.destroyed, false);
    h.advance(300);
    assert.equal(player.destroyed, true);
    if (group === groupCount) {
      assert.ok(nextPage.data.result);
      nextPage.onUnload();
    } else {
      nextPage.nextGroup();
      page = h.followRedirect(nextPage);
    }
  }
  assert.equal(h.mediaCalls.plays.filter((src) => src.endsWith('/training-training-end.mp3')).length, groupCount);
  assert.equal(h.mediaCalls.plays.filter((src) => src.endsWith('/training-rest-end.mp3')).length, 0);
  assert.equal(h.timers.size, 0);
});

test('训练倒计时提前结束时只保留已经增加的秒数提示', () => {
  const h = createRuntime({ trainingMedia: true });
  new TrainingStore(h.wx).saveAssessment('plank', 20, h.now());
  const page = h.openPage('training', { exerciseId: 'plank', purpose: 'plan' });
  page.onTargetInput({ detail: { value: '5' } });
  page.applyTarget();
  page.startCounting();
  h.advance(1000);
  page.endCounting();
  const summary = h.followRedirect(page);
  h.advance(5000);
  assert.deepEqual(h.mediaCalls.plays, ['wxfile://usr/training-count.mp3']);
  assert.equal(summary.data.result.actual, 1);
  assert.equal(h.timers.size, 0);
  summary.onUnload();
});
