const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRuntime } = require('./helpers/runtime');
const { pageEvents, trainingEvents } = require('./helpers/wxml-events');

function loadPage(name) {
  return createRuntime().loadPage(name);
}

test('四个运动从计划页点自由训练后进入准备页，可以开始计数或计时', () => {
  for (const { id } of loadPage('home').data.exercises) {
    const runtime = createRuntime();
    const plan = runtime.openPage('plan', { exerciseId: id });
    assert.equal(plan.data.plan.needsAssessment, true);
    pageEvents(plan, 'plan').tapButton('openFreeTraining', runtime);

    const page = runtime.followRedirect(plan);
    assert.equal(page.data.exercise.id, id);
    assert.equal(page.data.purpose, 'free');
    assert.equal(page.data.phase, 'idle');
    assert.equal(page.data.blockedMessage, '');
    const events = trainingEvents(page);
    events.tapButton('startCounting', runtime);
    assert.equal(page.data.phase, 'running');
    if (id === 'plank') runtime.advance(1000);
    else events.surfaceTouch();
    assert.equal(page.data.count, 1);
    page.onUnload();
  }
});

test('自由训练跳转只提交一次，失败时显示提示并允许重试', () => {
  const runtime = createRuntime();
  const plan = runtime.openPage('plan', { exerciseId: 'push-up' });
  const events = pageEvents(plan, 'plan');
  const redirectTo = runtime.wx.redirectTo;
  const pending = [];
  runtime.wx.redirectTo = (options) => pending.push(options);

  events.tapButton('openFreeTraining', runtime);
  plan.openFreeTraining(); // 模拟按钮禁用状态渲染完成前的额外点击。
  assert.equal(pending.length, 1);
  pending[0].fail({ errMsg: 'redirectTo:fail' });
  assert.equal(plan.data.openingFreeTraining, false);
  assert.match(plan.data.message, /无法打开训练页/);

  runtime.wx.redirectTo = redirectTo;
  events.tapButton('openFreeTraining', runtime);
  const page = runtime.followRedirect(plan);
  assert.equal(page.data.purpose, 'free');
  assert.equal(page.data.blockedMessage, '');
  page.onUnload();
});

test('首页/项目列表的全部入口均能加载对应运动，不串项目或单位', () => {
  const home = loadPage('home');
  const selection = loadPage('home');
  const cards = selection.data.exercises;
  assert.deepEqual(home.data.exercises.map((item) => item.id), ['push-up', 'sit-up', 'squat', 'plank']);
  assert.deepEqual(cards.map((item) => item.id), home.data.exercises.map((item) => item.id));
  const app = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../miniprogram/app.json'), 'utf8'));
  for (const card of [...cards, ...home.data.exercises]) {
    const url = new URL(card.trainingUrl, 'https://local.invalid');
    assert.ok(app.pages.includes(url.pathname.slice(1)));
    const training = loadPage('training');
    training.onLoad(Object.fromEntries(url.searchParams));
    assert.equal(training.data.exercise.id, card.id);
    assert.equal(training.data.exercise.name, card.name);
    assert.equal(training.data.exercise.unit, card.unit);
  }
});

test('计次与平板支撑展示语义独立，返回值不能修改运动配置', () => {
  const { EXERCISES } = require('../miniprogram/config/exercises');
  const training = loadPage('training');
  for (const id of ['push-up', 'sit-up', 'squat']) {
    training.onLoad({ exerciseId: id });
    assert.equal(training.data.exercise.unit, '次');
    assert.equal(training.data.exercise.isTimed, false);
    assert.equal(training.data.exercise.currentLabel, '本组次数');
  }
  training.onLoad({ exerciseId: 'plank' });
  assert.equal(training.data.exercise.unit, '秒');
  assert.equal(training.data.exercise.isTimed, true);
  assert.equal(training.data.exercise.currentLabel, '本组用时');
  training.data.exercise.unit = 'changed';
  assert.equal(EXERCISES.find((item) => item.id === 'plank').unit, '秒');
  training.onLoad({ exerciseId: 'plank' });
  assert.equal(training.data.exercise.unit, '秒');
});

test('缺失/异常项目参数进入选择状态，并清除已有项目而不误开训练', () => {
  const training = loadPage('training');
  for (const options of [undefined, null, {}, { exerciseId: '' }, { exerciseId: 'unknown' },
    { exerciseId: '__proto__' }, { exerciseId: ['plank'] }, { exerciseId: 1 }, { exerciseId: '../home' }]) {
    training.onLoad({ exerciseId: 'push-up' });
    assert.equal(training.data.exercise.id, 'push-up');
    training.onLoad(options);
    assert.equal(training.data.exercise, null);
  }
});

test('项目选择合并到训练页，旧路由和项目编号不再出现', () => {
  const readTemplate = (name) => fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/' + name + '/index.wxml'), 'utf8');
  function getNavigator(name, url) {
    const match = [...readTemplate(name).matchAll(/<navigator\b([^>]*)>/g)].find(([, attributes]) => attributes.includes('url="' + url + '"'));
    assert.ok(match, name + ' needs navigator ' + url);
    return (match[1].match(/open-type="([^"]+)"/) || [null, 'navigate'])[1];
  }
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../miniprogram/app.json'), 'utf8'));
  assert.equal(config.pages.includes('pages/exercises/index'), false);
  assert.equal(fs.existsSync(path.resolve(__dirname, '../miniprogram/pages/exercises/index.wxml')), false);
  assert.equal(readTemplate('home').includes('item.number'), false);
  assert.equal(readTemplate('home').includes('pages/exercises/'), false);
  assert.equal(readTemplate('training').includes('bindchange="onExerciseChange"'), true);
  assert.equal(readTemplate('training').includes('bindchange="onSortChange"'), true);
  for (const item of loadPage('home').data.exercises) assert.equal(item.number, undefined);
  assert.equal(getNavigator('home', '{{item.trainingUrl}}'), 'navigate');
  assert.equal(getNavigator('home', '/pages/history/index'), 'switchTab');
});
