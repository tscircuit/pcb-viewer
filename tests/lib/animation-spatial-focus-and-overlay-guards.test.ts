import { afterEach, describe, expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { identity, translate } from "transformation-matrix"
import { getPcbComponentFocus } from "../../src/lib/get-pcb-component-focus"
import {
  createTraceOverlayElementIndex,
  getTraceOverlayInfo,
} from "../../src/lib/get-trace-overlay-text"
import {
  createPrimitiveSpatialIndex,
  getPrimitivesNearPoint,
} from "../../src/lib/primitive-spatial-index"
import type { Primitive } from "../../src/lib/types"
import { animateTransform } from "../../src/lib/util/transform-animation"

const originalWindow = globalThis.window

afterEach(() => {
  globalThis.window = originalWindow
})

describe("animateTransform", () => {
  test("clamps negative frame timestamps and finishes cleanly when durationMs <= 0", () => {
    const callbacks: Array<(ts: number) => void> = []
    let nextId = 1
    globalThis.window = {
      requestAnimationFrame: (cb: (ts: number) => void) => {
        callbacks.push(cb)
        return nextId++
      },
      cancelAnimationFrame: () => {},
    } as unknown as Window & typeof globalThis

    const updates: Array<{ e: number; f: number }> = []
    const start = identity()
    const end = translate(100, 50)
    const nowBefore = performance.now()

    animateTransform({
      startTransform: start,
      endTransform: end,
      durationMs: 200,
      onUpdate: (m) => updates.push({ e: m.e, f: m.f }),
      setAnimationFrameId: () => {},
    })

    // Simulate a vsync timestamp earlier than performance.now()
    callbacks.shift()!(nowBefore - 20)
    expect(updates[0]!.e).toBeGreaterThanOrEqual(0)
    expect(updates[0]!.f).toBeGreaterThanOrEqual(0)

    // Zero duration must snap cleanly to endTransform without NaN
    callbacks.length = 0
    const zeroUpdates: Array<{ a: number; e: number; f: number }> = []
    let completed = false
    animateTransform({
      startTransform: start,
      endTransform: end,
      durationMs: 0,
      onUpdate: (m) => zeroUpdates.push({ a: m.a, e: m.e, f: m.f }),
      setAnimationFrameId: () => {},
      onComplete: () => {
        completed = true
      },
    })
    callbacks.shift()!(performance.now())
    expect(completed).toBe(true)
    expect(zeroUpdates.at(-1)).toEqual({ a: 1, e: 100, f: 50 })
  })
})

describe("primitive-spatial-index", () => {
  test("ignores non-finite trace widths and preserves primitives with non-finite bounds", () => {
    const validPad = {
      pcb_drawing_type: "rect",
      x: 5,
      y: 5,
      w: 2,
      h: 2,
      layer: "top_copper",
      _element: { type: "pcb_smtpad", pcb_smtpad_id: "pad_1" },
    } as unknown as Primitive

    const nanWidthTrace = {
      pcb_drawing_type: "line",
      x1: 0,
      y1: 0,
      x2: 2,
      y2: 0,
      width: Number.NaN,
      layer: "top_copper",
      _element: { type: "pcb_trace", pcb_trace_id: "trace_1" },
    } as unknown as Primitive

    const nanBoundsPrimitive = {
      pcb_drawing_type: "rect",
      x: Number.NaN,
      y: 0,
      w: 1,
      h: 1,
      layer: "top_copper",
    } as unknown as Primitive

    const index = createPrimitiveSpatialIndex([
      validPad,
      nanWidthTrace,
      nanBoundsPrimitive,
    ])

    expect(Number.isFinite(index.maxTraceWidth)).toBe(true)
    const nearby = getPrimitivesNearPoint({
      point: { x: 5, y: 5 },
      realToScreenScale: 10,
      spatialIndex: index,
    })
    expect(nearby).toContain(validPad)
    expect(nearby).toContain(nanBoundsPrimitive)
  })
})

describe("getPcbComponentFocus", () => {
  test("ignores degenerate polygons with non-finite boxes when computing world bounds", () => {
    const elements: AnyCircuitElement[] = [
      {
        type: "pcb_component",
        pcb_component_id: "comp_1",
        source_component_id: "src_1",
        center: { x: 10, y: 20 },
        width: 4,
        height: 2,
        layer: "top",
        rotation: 0,
        obstructs_within_bounds: true,
      },
      {
        type: "pcb_smtpad",
        pcb_smtpad_id: "pad_valid",
        pcb_component_id: "comp_1",
        shape: "rect",
        x: 10,
        y: 20,
        width: 2,
        height: 1,
        layer: "top",
      },
      {
        type: "pcb_smtpad",
        pcb_smtpad_id: "pad_empty",
        pcb_component_id: "comp_1",
        shape: "polygon",
        points: [],
        layer: "top",
      },
    ]

    const focus = getPcbComponentFocus(elements, "comp_1", 800, 600)
    expect(focus).toBeDefined()
    expect(Number.isFinite(focus!.bounds.minX)).toBe(true)
    expect(Number.isFinite(focus!.bounds.maxX)).toBe(true)
    expect(Number.isFinite(focus!.bounds.minY)).toBe(true)
    expect(Number.isFinite(focus!.bounds.maxY)).toBe(true)
  })
})

describe("getTraceOverlayInfo", () => {
  test("does not render NaN or Infinity trace lengths", () => {
    const elements: AnyCircuitElement[] = [
      {
        type: "source_trace",
        source_trace_id: "st_1",
        connected_source_port_ids: [],
        connected_source_net_ids: [],
        name: "CLK",
        max_length: Number.POSITIVE_INFINITY,
      },
    ]
    const index = createTraceOverlayElementIndex(elements)

    const info = getTraceOverlayInfo({
      primitiveElement: {
        type: "pcb_trace",
        pcb_trace_id: "pt_1",
        source_trace_id: "st_1",
        trace_length: Number.NaN,
        route: [],
      },
      traceOverlayElementIndex: index,
    })

    expect(info).toEqual({
      name: "CLK",
      text: "",
      isOverLength: false,
    })
  })
})
