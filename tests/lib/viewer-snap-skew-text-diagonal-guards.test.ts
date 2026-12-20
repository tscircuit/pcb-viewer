import { describe, expect, test } from "bun:test"
import {
  convertTextToLines,
  getTextMetrics,
} from "../../src/lib/convert-text-to-lines"
import { getPhaseSkewText } from "../../src/lib/phase-skew/get-phase-skew-text"
import { calculateDiagonalLabel } from "../../src/lib/util/calculate-diagonal-label"
import { getPrimitiveSnapPoints } from "../../src/lib/util/get-primitive-snap-points"

describe("getPhaseSkewText", () => {
  test("does not emit NaN or Infinity labels for non-finite skew values", () => {
    expect(getPhaseSkewText(Number.NaN)).toBe("In phase")
    expect(getPhaseSkewText(Number.POSITIVE_INFINITY)).toBe("In phase")
    expect(getPhaseSkewText(Number.NEGATIVE_INFINITY)).toBe("In phase")
    expect(getPhaseSkewText(1.5)).toBe("Leading 1.500 mm")
    expect(getPhaseSkewText(-1.5)).toBe("Lagging 1.500 mm")
  })
})

describe("convertTextToLines and getTextMetrics", () => {
  test("guards non-finite or non-positive font sizes and non-finite positions", () => {
    const nanMetrics = getTextMetrics({
      _pcb_drawing_object_id: "text_1",
      pcb_drawing_type: "text",
      text: "AB",
      x: 0,
      y: 0,
      size: Number.NaN,
      layer: "top_silkscreen",
    })
    expect(nanMetrics).toEqual({
      width: 0,
      height: 0,
      lineHeight: 0,
      lineSpacing: 0,
      lineCount: 0,
    })

    const infLines = convertTextToLines({
      _pcb_drawing_object_id: "text_2",
      pcb_drawing_type: "text",
      text: "AB",
      x: 0,
      y: 0,
      size: Number.POSITIVE_INFINITY,
      layer: "top_silkscreen",
    })
    expect(infLines).toEqual([])

    const nanPosLines = convertTextToLines({
      _pcb_drawing_object_id: "text_3",
      pcb_drawing_type: "text",
      text: "AB",
      x: Number.NaN,
      y: 0,
      size: 10,
      layer: "top_silkscreen",
    })
    expect(nanPosLines).toEqual([])
  })
})

describe("getPrimitiveSnapPoints", () => {
  test("guards non-finite rotation and missing polygon vertices", () => {
    const rectSnaps = getPrimitiveSnapPoints({
      _pcb_drawing_object_id: "rect_1",
      pcb_drawing_type: "rect",
      x: 5,
      y: 10,
      w: 4,
      h: 2,
      layer: "top",
      ccw_rotation: Number.NaN,
    })
    expect(rectSnaps.length).toBe(9)
    for (const snap of rectSnaps) {
      expect(Number.isFinite(snap.point.x)).toBe(true)
      expect(Number.isFinite(snap.point.y)).toBe(true)
    }

    const ovalSnaps = getPrimitiveSnapPoints({
      _pcb_drawing_object_id: "oval_1",
      pcb_drawing_type: "oval",
      x: 0,
      y: 0,
      rX: 4,
      rY: 2,
      layer: "top",
      ccw_rotation: Number.POSITIVE_INFINITY,
    })
    for (const snap of ovalSnaps) {
      expect(Number.isFinite(snap.point.x)).toBe(true)
      expect(Number.isFinite(snap.point.y)).toBe(true)
    }

    expect(
      getPrimitiveSnapPoints({
        _pcb_drawing_object_id: "poly_1",
        pcb_drawing_type: "polygon",
        points: undefined as any,
        layer: "top",
      }),
    ).toEqual([])
  })
})

describe("calculateDiagonalLabel", () => {
  test("returns finite hidden result for non-finite coordinates", () => {
    const result = calculateDiagonalLabel({
      dimensionStart: { x: 0, y: 0 },
      dimensionEnd: { x: Number.NaN, y: 10 },
      screenDimensionStart: { x: 0, y: 0 },
      screenDimensionEnd: { x: 100, y: 100 },
      flipX: false,
      flipY: false,
    })
    expect(result).toEqual({
      distance: 0,
      screenDistance: 0,
      x: 0,
      y: 0,
      show: false,
    })
  })
})
