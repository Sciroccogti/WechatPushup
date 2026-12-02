const RIPPLE_DURATION_MS = 1400;
const COUNTS_PER_COLOR = 10;
// 按色轮排列，最深一档仍保留深蓝文字的可读性。
const COLOR_WHEEL = [
  [[230, 242, 255], [101, 157, 224]], // 蓝
  [[241, 234, 255], [160, 141, 221]], // 紫
  [[255, 234, 248], [203, 126, 175]], // 玫红
  [[255, 239, 238], [216, 135, 131]], // 红
  [[255, 240, 222], [217, 151, 94]], // 橙
  [[255, 246, 217], [199, 168, 86]], // 黄
  [[232, 248, 232], [118, 173, 121]], // 绿
  [[229, 248, 246], [87, 173, 174]] // 青
];

function trainingFeedbackColor(count = 0, target = null, groupIndex = 0) {
  let colorIndex = groupIndex;
  let progress;
  if (target === null) {
    // 第10次留在当前色的最深一档，第11次进入下一色。
    colorIndex = Math.floor(Math.max(0, count - 1) / COUNTS_PER_COLOR);
    progress = (count - colorIndex * COUNTS_PER_COLOR) / COUNTS_PER_COLOR;
  } else {
    progress = Math.min(count / target, 1);
  }
  const [light, dark] = COLOR_WHEEL[colorIndex % COLOR_WHEEL.length];
  // 向上取整，避免目标较大时提前显示最终颜色。
  const channels = light.map((value, index) => Math.ceil(dark[index] + (value - dark[index]) * (1 - progress)));
  return '#' + channels.map((value) => value.toString(16).padStart(2, '0')).join('');
}

function touchFeedbackPoint(event) {
  const point = event && ((event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]));
  const x = point && point.clientX;
  const y = point && point.clientY;
  return { x: Number.isFinite(x) ? Math.max(0, x) + 'px' : '50vw', y: Number.isFinite(y) ? Math.max(0, y) + 'px' : '50vh' };
}

module.exports = { trainingFeedbackColor, touchFeedbackPoint, RIPPLE_DURATION_MS };
