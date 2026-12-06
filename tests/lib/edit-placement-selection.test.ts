import { expect, test } from "bun:test"
import type { AnyCircuitElement, PcbComponent } from "circuit-json"
import { compose, scale, translate } from "transformation-matrix"
import {
  findPcbComponentAtPoint,
  getComponentHitBounds,
  isMouseDownClaimedByPlacement,
  markMouseDownClaimedByPlacement,
} from "../../src/components/EditPlacementOverlay"

const transform = compose(translate(400, 300), scale(40, -40))

test("footprint hit-testing matches child pads when pcb_component size is undersized or zero", () => {
  const component: PcbComponent = {
    type: "pcb_component",
    pcb_component_id: "pcb_comp_1",
    source_component_id: "src_comp_1",
    center: { x: 0, y: 0 },
    width: 0,
    height: 0,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  }
  const elements: AnyCircuitElement[] = [
    component,
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pad_1",
      pcb_component_id: "pcb_comp_1",
      shape: "rect",
      x: 4,
      y: 0,
      width: 1.2,
      height: 1.6,
      layer: "top",
    },
    {
      type: "pcb_plated_hole",
      pcb_plated_hole_id: "hole_1",
      pcb_component_id: "pcb_comp_1",
      shape: "circle",
      x: -4,
      y: 2,
      outer_diameter: 1.8,
      hole_diameter: 0.9,
      layers: ["top", "bottom"],
    },
  ]

  const bounds = getComponentHitBounds(component, elements)
  expect(bounds).not.toBeNull()
  expect(bounds!.minX).toBeCloseTo(-4.9, 5)
  expect(bounds!.maxX).toBeCloseTo(4.6, 5)
  expect(bounds!.minY).toBeCloseTo(-0.8, 5)
  expect(bounds!.maxY).toBeCloseTo(2.9, 5)

  expect(
    findPcbComponentAtPoint({
      soup: elements,
      rwPoint: { x: 4.2, y: 0.3 },
      transform,
    })?.pcb_component_id,
  ).toBe("pcb_comp_1")

  expect(
    findPcbComponentAtPoint({
      soup: elements,
      rwPoint: { x: -4.4, y: 2.2 },
      transform,
    })?.pcb_component_id,
  ).toBe("pcb_comp_1")

  expect(
    findPcbComponentAtPoint({
      soup: elements,
      rwPoint: { x: 20, y: 20 },
      transform,
    }),
  ).toBeNull()
})

test("claiming a mousedown for footprint placement synchronously blocks canvas pan drag", () => {
  const footprintMouseDown = new Event("mousedown")
  const emptyCanvasMouseDown = new Event("mousedown")

  expect(isMouseDownClaimedByPlacement(footprintMouseDown)).toBe(false)
  markMouseDownClaimedByPlacement(footprintMouseDown)
  expect(isMouseDownClaimedByPlacement(footprintMouseDown)).toBe(true)
  expect(isMouseDownClaimedByPlacement(emptyCanvasMouseDown)).toBe(false)
})
