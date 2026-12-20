import { applyToPoint, compose, rotate, translate } from "transformation-matrix"
import type { Line } from "../types"

export function rotateText(rotateTextParams: {
  lines: Line[]
  anchorPoint: { x: number; y: number }
  ccwRotation: number
}) {
  const { lines, anchorPoint, ccwRotation } = rotateTextParams
  if (!Number.isFinite(ccwRotation) || ccwRotation === 0) return lines
  const rad = (ccwRotation * Math.PI) / 180
  const rotationMatrix = rotate(rad)

  // Create rotation transform around anchor point
  const transform = compose(
    translate(anchorPoint.x, anchorPoint.y),
    rotationMatrix,
    translate(-anchorPoint.x, -anchorPoint.y),
  )
  return lines.map((line) => {
    const p1 = applyToPoint(transform, { x: line.x1, y: line.y1 })
    const p2 = applyToPoint(transform, { x: line.x2, y: line.y2 })
    return {
      ...line,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
    }
  })
}
