export function getBrepRingPoints(
  vertices: ReadonlyArray<{ x: number; y: number; bulge?: number }>,
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = []
  const count = vertices.length
  if (count === 0) return points
  for (let index = 0; index < count; index++) {
    const start = vertices[index]
    const end = vertices[(index + 1) % count]
    if (!start || !end) continue
    points.push({ x: start.x, y: start.y })
    const bulge = start.bulge ?? 0
    if (bulge === 0) continue
    const dx = end.x - start.x
    const dy = end.y - start.y
    if (dx === 0 && dy === 0) continue
    const sweep = 4 * Math.atan(bulge)
    const cotHalf = (1 - bulge * bulge) / (4 * bulge)
    const centerX = (start.x + end.x) / 2 - dy * cotHalf
    const centerY = (start.y + end.y) / 2 + dx * cotHalf
    const radius = Math.hypot(start.x - centerX, start.y - centerY)
    const startAngle = Math.atan2(start.y - centerY, start.x - centerX)
    const fullTurn = 2 * Math.PI
    for (const cardinal of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const rawDelta = sweep > 0 ? cardinal - startAngle : startAngle - cardinal
      const delta = ((rawDelta % fullTurn) + fullTurn) % fullTurn
      if (delta <= Math.abs(sweep) + 1e-12) {
        points.push({
          x: centerX + radius * Math.cos(cardinal),
          y: centerY + radius * Math.sin(cardinal),
        })
      }
    }
  }
  return points
}
