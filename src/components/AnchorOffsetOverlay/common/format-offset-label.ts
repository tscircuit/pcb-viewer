const LENGTH_UNIT_SUFFIX_REGEX = /(?:mm|cm|m|um|µm|mil|in|inch)$/i

/** Format an anchor offset label, appending "mm" only when the display offset
 * doesn't already carry a unit (e.g. "5mm" from core vs. a computed 5.00). */
export const formatOffsetLabel = (
  displayOffset: string | number | undefined,
  computedOffsetMm: number,
): string => {
  const rawValue =
    displayOffset === undefined || displayOffset === null
      ? ""
      : String(displayOffset)
  const trimmed = rawValue.trim()
  const value =
    trimmed.length > 0
      ? rawValue
      : (Number.isFinite(computedOffsetMm) ? computedOffsetMm : 0).toFixed(2)
  return LENGTH_UNIT_SUFFIX_REGEX.test(value.trim()) ? value : `${value}mm`
}
