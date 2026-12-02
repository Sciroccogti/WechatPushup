const RIPPLE_DURATION_MS = 1400;
const INITIAL_COLOR = [242, 245, 250];
const MID_COLOR = [200, 223, 248];
const DARKEST_COLOR = [108, 160, 220];
const EARLY_STEPS = 8;
const MAX_STEPS = 100;

function trainingFeedbackColor(count = 0) {
  // 前几次更明显，之后细步加深，最深蓝色与文字仍有足够对比。
  const step = Math.min(count, MAX_STEPS);
  const early = step <= EARLY_STEPS;
  const from = early ? INITIAL_COLOR : MID_COLOR;
  const to = early ? MID_COLOR : DARKEST_COLOR;
  const progress = early ? step / EARLY_STEPS : (step - EARLY_STEPS) / (MAX_STEPS - EARLY_STEPS);
  const channels = from.map((value, index) => Math.round(value + (to[index] - value) * progress));
  return '#' + channels.map((value) => value.toString(16).padStart(2, '0')).join('');
}

function touchFeedbackPoint(event) {
  const point = event && ((event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]));
  const x = point && point.clientX;
  const y = point && point.clientY;
  return { x: Number.isFinite(x) ? Math.max(0, x) + 'px' : '50vw', y: Number.isFinite(y) ? Math.max(0, y) + 'px' : '50vh' };
}

module.exports = { trainingFeedbackColor, touchFeedbackPoint, RIPPLE_DURATION_MS };
