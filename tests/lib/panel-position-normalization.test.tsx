import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { identity } from "transformation-matrix"
import { Circuit } from "tscircuit"
import { drawPcbPanelElements } from "../../src/lib/draw-pcb-panel"
import { getPcbViewportBounds } from "../../src/lib/get-pcb-viewport-bounds"
import { normalizePcbPanelElements } from "../../src/lib/normalize-pcb-panel-elements"

test("centers half-size offset panel around origin-centered child boards (#526)", async () => {
  const circuit = new Circuit()
  circuit.add(
    <panel width="50mm" height="20mm">
      <board width="20mm" height="15mm" routingDisabled>
        <resistor resistance="1k" footprint="0402" name="R1" />
      </board>
      <board width="20mm" height="15mm" routingDisabled>
        <resistor resistance="1k" footprint="0402" name="R2" />
      </board>
    </panel>,
  )
  await circuit.renderUntilSettled()

  const elements = (circuit.getCircuitJson() as AnyCircuitElement[]).map(
    (element) =>
      element.type === "pcb_panel"
        ? {
            ...element,
            center: { x: element.width / 2, y: element.height / 2 },
          }
        : element,
  )

  expect(getPcbViewportBounds(elements)).toEqual({
    center: { x: 0, y: 0 },
    width: 50,
    height: 20,
  })

  const pathPoints: Array<{ x: number; y: number }> = []
  const ctx = {
    beginPath: () => {},
    moveTo: (x: number, y: number) => {
      pathPoints.push({ x, y })
    },
    lineTo: (x: number, y: number) => {
      pathPoints.push({ x, y })
    },
    closePath: () => {},
    stroke: () => {},
    fill: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    arc: () => {},
    setLineDash: () => {},
    lineCap: "round",
    lineJoin: "round",
    lineWidth: 1,
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
  }
  const canvasStub = JSON.parse(
    '{"width":200,"height":100}',
  ) as HTMLCanvasElement
  Object.assign(canvasStub, {
    getContext: () => ctx,
  })

  drawPcbPanelElements({
    canvas: canvasStub,
    elements,
    layers: [],
    realToCanvasMat: identity(),
  })

  const xs = pathPoints.map((pt) => pt.x)
  const ys = pathPoints.map((pt) => pt.y)
  expect(Math.min(...xs)).toBeCloseTo(-25, 5)
  expect(Math.max(...xs)).toBeCloseTo(25, 5)
  expect(Math.min(...ys)).toBeCloseTo(-10, 5)
  expect(Math.max(...ys)).toBeCloseTo(10, 5)
})

test("preserves panels whose child boards already fit inside the half-size offset bounds", async () => {
  const circuit = new Circuit()
  circuit.add(
    <panel width="80mm" height="60mm">
      <board width="40mm" height="20mm" routingDisabled />
    </panel>,
  )
  await circuit.renderUntilSettled()

  const quadrantPanelElements = (
    circuit.getCircuitJson() as AnyCircuitElement[]
  ).map((element) => {
    if (element.type === "pcb_panel") {
      return { ...element, center: { x: 40, y: 30 } }
    }
    if (element.type === "pcb_board") {
      return { ...element, center: { x: 20, y: 15 } }
    }
    return element
  })

  expect(normalizePcbPanelElements(quadrantPanelElements)).toBe(
    quadrantPanelElements,
  )
  expect(getPcbViewportBounds(quadrantPanelElements)).toEqual({
    center: { x: 40, y: 30 },
    width: 80,
    height: 60,
  })
})

test("normalizes half-size offset panel when child boards define geometry via outline", async () => {
  const circuit = new Circuit()
  circuit.add(
    <panel width="60mm" height="30mm">
      <board
        outline={[
          { x: -12, y: -8 },
          { x: 12, y: -8 },
          { x: 12, y: 8 },
          { x: -12, y: 8 },
        ]}
        routingDisabled
      />
    </panel>,
  )
  await circuit.renderUntilSettled()

  const outlineBoardElements = (
    circuit.getCircuitJson() as AnyCircuitElement[]
  ).map((element) => {
    if (element.type === "pcb_panel") {
      return { ...element, center: { x: 30, y: 15 } }
    }
    if (element.type === "pcb_board") {
      return { ...element, center: { x: 200, y: 200 }, width: 0, height: 0 }
    }
    return element
  })

  const normalized = normalizePcbPanelElements(outlineBoardElements)
  expect(normalized).not.toBe(outlineBoardElements)
  expect(getPcbViewportBounds(outlineBoardElements)).toEqual({
    center: { x: 0, y: 0 },
    width: 60,
    height: 30,
  })
})
