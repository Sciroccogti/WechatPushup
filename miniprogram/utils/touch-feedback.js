const PALETTE = Object.freeze(['#edf5ff', '#b6d4fa', '#dceaff', '#a9cdf7', '#e5f0ff', '#bfdafa', '#d2e4fc']);
const RIPPLE_DURATION_MS = 1400;
const brightness = (color) => {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => sum + weight * parseInt(color.slice(1 + index * 2, 3 + index * 2), 16), 0);
};

function nextTouchFeedback(event, previousColor, random = Math.random) {
  // 同一蓝色系内拉开相邻明暗，避免“换了颜色却看不出来”。
  const previousBrightness = brightness(previousColor);
  const distinct = PALETTE.filter((color) => previousBrightness === null || Math.abs(brightness(color) - previousBrightness) >= 18);
  const colors = distinct.length ? distinct : PALETTE.filter((color) => color !== previousColor);
  const value = random();
  const index = Number.isFinite(value) ? Math.max(0, Math.min(colors.length - 1, Math.floor(value * colors.length))) : 0;
  const point = event && ((event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]));
  const x = point && point.clientX;
  const y = point && point.clientY;
  return { color: colors[index], x: Number.isFinite(x) ? Math.max(0, x) + 'px' : '50vw', y: Number.isFinite(y) ? Math.max(0, y) + 'px' : '50vh' };
}

module.exports = { nextTouchFeedback, PALETTE, RIPPLE_DURATION_MS };
