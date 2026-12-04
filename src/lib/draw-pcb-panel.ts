import type { AnyCircuitElement, PcbRenderLayer } from "circuit-json"
import { CircuitToCanvasDrawer } from "circuit-to-canvas"
import type { Matrix } from "transformation-matrix"
import { isPcbPanelElement } from "./is-pcb-panel-element"
import { normalizePcbPanelElement } from "./normalize-pcb-panel-element"

export { isPcbPanelElement }

export function drawPcbPanelElements({
  canvas,
  elements,
  layers,
  realToCanvasMat,
  drawSoldermask,
}: {
  canvas: HTMLCanvasElement
  elements: AnyCircuitElement[]
  layers: PcbRenderLayer[]
  realToCanvasMat: Matrix
  drawSoldermask?: boolean
}) {
  const drawer = new CircuitToCanvasDrawer(canvas)

  drawer.realToCanvasMat = realToCanvasMat

  const pcbPanelElements = elements
    .filter(isPcbPanelElement)
    .map((panel) => normalizePcbPanelElement(panel, elements))

  for (const element of pcbPanelElements) {
    drawer.drawElements([element], {
      layers,
      ...(drawSoldermask !== undefined ? { drawSoldermask } : {}),
    })
  }
}
