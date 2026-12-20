import { describe, expect, test } from "bun:test"
import { compose, rotate, scale } from "transformation-matrix"
import { formatOffsetLabel } from "../../src/components/AnchorOffsetOverlay/common/format-offset-label"
import { getPhaseSkewAtPoint } from "../../src/lib/phase-skew/get-phase-skew-at-point"
import { rotateText } from "../../src/lib/util/rotate-text"
import { scaleOnly } from "../../src/lib/util/scale-only"

describe("scaleOnly guards", () => {
  test("computes uniform scale for rotated matrices and tolerates floating-point drift", () => {
    const rotated90 = compose(rotate(Math.PI / 2), scale(2, 2))
    expect(scaleOnly(rotated90, 5)).toBeCloseTo(10, 6)

    const drifted = {
      a: 2,
      b: 0,
      c: 0,
      d: 2 + 1e-12,
      e: 0,
      f: 0,
    }
    expect(scaleOnly(drifted, 3)).toBeCloseTo(6, 6)
  })

  test("still rejects genuinely non-uniform scaling", () => {
    expect(() => scaleOnly(scale(2, 4), 1)).toThrow(
      "Cannot scale non-uniformly",
    )
  })
})

describe("formatOffsetLabel guards", () => {
  test("preserves existing length units case-insensitively and falls back on blank strings", () => {
    expect(formatOffsetLabel("5MM", 1)).toBe("5MM")
    expect(formatOffsetLabel("100mil", 1)).toBe("100mil")
    expect(formatOffsetLabel("2.5in", 1)).toBe("2.5in")
    expect(formatOffsetLabel("   ", 3.5)).toBe("3.50mm")
  })
})

describe("rotateText guards", () => {
  test("returns lines unchanged when ccwRotation is non-finite", () => {
    const lines = [
      {
        _pcb_drawing_object_id: "line_1",
        pcb_drawing_type: "line" as const,
        x1: 0,
        y1: 0,
        x2: 10,
        y2: 0,
        width: 1,
        layer: "top" as const,
      },
    ]

    const result = rotateText({
      lines,
      anchorPoint: { x: 0, y: 0 },
      ccwRotation: Number.POSITIVE_INFINITY,
    })

    expect(result).toEqual(lines)
  })
})

describe("getPhaseSkewAtPoint guards", () => {
  test("returns null for non-finite query points instead of NaN", () => {
    const skew = getPhaseSkewAtPoint({
      point: { x: Number.NaN, y: 0 },
      layer: "top",
      trace: {
        pcb_trace_id: "trace_1",
        segments: [
          {
            start: { x: 0, y: 0 },
            end: { x: 10, y: 0 },
            layer: "top",
            width: 0.15,
            start_length_difference_mm: 0.1,
            end_length_difference_mm: 0.5,
          },
        ],
      },
    })

    expect(skew).toBeNull()
  })
})
