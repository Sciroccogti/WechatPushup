// Each leg occupies half the leaf. Reserve 100% for an accepted count.
function cyclePercent(fraction, returning = false) {
  const leg = Math.max(0, Math.min(1, fraction));
  return Math.min(99, Math.round(50 * (returning ? 1 + leg : leg)));
}

module.exports = { cyclePercent };
