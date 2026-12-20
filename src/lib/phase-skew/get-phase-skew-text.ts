/** Labels a trace that has run farther than its partner as leading and one that has run less as lagging. */
export function getPhaseSkewText(differenceMm: number): string {
  if (!Number.isFinite(differenceMm) || Math.abs(differenceMm) < 0.0005)
    return "In phase"
  const skewMm = Math.abs(differenceMm).toFixed(3)
  if (differenceMm > 0) return `Leading ${skewMm} mm`
  return `Lagging ${skewMm} mm`
}
