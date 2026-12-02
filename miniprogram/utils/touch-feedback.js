const RIPPLE_DURATION_MS = 1400;
const COUNTS_PER_COLOR = 10;
// 从浅色到深色排列，文字随背景亮度切换。
const COLOR_WHEEL = [
  [[230, 242, 255], [25, 72, 134]], // 蓝
  [[241, 234, 255], [80, 54, 141]], // 紫
  [[255, 234, 248], [132, 44, 108]], // 玫红
  [[255, 239, 238], [141, 52, 49]], // 红
  [[255, 240, 222], [147, 69, 15]], // 橙
  [[255, 246, 217], [117, 88, 18]], // 黄
  [[232, 248, 232], [36, 98, 59]], // 绿
  [[229, 248, 246], [30, 101, 112]] // 青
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

function trainingFeedbackTextColor(color) {
  const weights = [0.2126, 0.7152, 0.0722];
  const luminance = weights.reduce((sum, weight, index) => {
    const channel = parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + weight * linear;
  }, 0);
  // 中间亮度使用近黑色，保证切换至白字前仍有足够对比度。
  if (luminance >= 0.294) return '#182e49';
  return luminance >= 0.183 ? '#03060a' : '#ffffff';
}

module.exports = { trainingFeedbackColor, trainingFeedbackTextColor, touchFeedbackPoint, RIPPLE_DURATION_MS };
