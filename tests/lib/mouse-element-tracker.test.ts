import { expect, it } from "bun:test"
import type { PcbTrace } from "circuit-json"
import { getPrimitivesUnderPoint } from "../../src/components/MouseElementTracker"
import type { Line } from "../../src/lib/types"

const trace: PcbTrace = {
  type: "pcb_trace",
  pcb_trace_id: "trace_0",
  route: [],
}

const createTracePrimitive = (layer: "top" | "bottom"): Line => ({
  _pcb_drawing_object_id: `line_${layer}`,
  _element: trace,
  pcb_drawing_type: "line",
  x1: 0,
  y1: 0,
  x2: 1,
  y2: 0,
  width: 0.15,
  layer,
})

it("only hit-tests PCB traces on the selected layer", () => {
  const topTrace = createTracePrimitive("top")
  const bottomTrace = createTracePrimitive("bottom")

  expect(
    getPrimitivesUnderPoint({
      primitives: [topTrace, bottomTrace],
      rwPoint: { x: 0.5, y: 0 },
      selectedLayer: "top",
      transform: { a: 40, b: 0, c: 0, d: 40, e: 0, f: 0 },
    }),
  ).toEqual([topTrace])
})

it("hit-tests hidden traces while X-Ray is active so clicking the net can exit", () => {
  const bottomTrace = createTracePrimitive("bottom")
  expect(
    getPrimitivesUnderPoint({
      includeHiddenTraces: true,
      primitives: [bottomTrace],
      rwPoint: { x: 0.5, y: 0 },
      selectedLayer: "top",
      transform: { a: 40, b: 0, c: 0, d: -40, e: 0, f: 0 },
    }),
  ).toEqual([bottomTrace])
})

const rotatedPad = {
  _pcb_drawing_object_id: "rotated_pad",
  _element: { type: "pcb_smtpad", pcb_smtpad_id: "p", shape: "rotated_rect" },
  pcb_drawing_type: "rect",
  x: 0,
  y: 0,
  w: 2,
  h: 0.5,
  ccw_rotation: 45,
} as any

const hoverAt = (point: { x: number; y: number }) =>
  getPrimitivesUnderPoint({
    primitives: [rotatedPad],
    rwPoint: point,
    selectedLayer: "top",
    transform: { a: 40, b: 0, c: 0, d: 40, e: 0, f: 0 },
  })

it("hit-tests a rotated pad along its own axes", () => {
  expect(hoverAt({ x: 0.636, y: 0.636 })).toEqual([rotatedPad])
  expect(hoverAt({ x: -0.141, y: 0.141 })).toEqual([rotatedPad])
})

it("does not hover the empty corner a rotated pad leaves behind", () => {
  expect(hoverAt({ x: 0.9, y: 0 })).toEqual([])
  expect(hoverAt({ x: 0, y: -0.9 })).toEqual([])
})
