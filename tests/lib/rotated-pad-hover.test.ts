import { expect, test } from "bun:test"
import type { PcbSmtPad } from "circuit-json"
import { getPrimitivesUnderPoint } from "../../src/components/MouseElementTracker"
import { convertElementToPrimitives } from "../../src/lib/convert-element-to-primitive"

const getHoveredPadIds = (pad: PcbSmtPad, rwPoint: { x: number; y: number }) =>
  getPrimitivesUnderPoint({
    primitives: convertElementToPrimitives(pad, [pad]),
    rwPoint,
    selectedLayer: "top",
    transform: { a: 40, b: 0, c: 0, d: -40, e: 0, f: 0 },
  }).map((primitive) => (primitive._element as PcbSmtPad).pcb_smtpad_id)

test("hover hit-testing follows the rotation of rotated rect and pill pads", () => {
  const rotatedRect: PcbSmtPad = {
    type: "pcb_smtpad",
    pcb_smtpad_id: "rotated_rect_pad",
    shape: "rotated_rect",
    x: 0,
    y: 0,
    width: 2,
    height: 0.5,
    ccw_rotation: 45,
    layer: "top",
  }
  const rotatedPill: PcbSmtPad = {
    type: "pcb_smtpad",
    pcb_smtpad_id: "rotated_pill_pad",
    shape: "rotated_pill",
    x: 0,
    y: 0,
    width: 2,
    height: 0.5,
    radius: 0.25,
    ccw_rotation: 45,
    layer: "top",
  }

  // 0.85mm out along the long axis of a 2mm x 0.5mm pad rotated by 45 degrees
  const onRotatedPad = {
    x: 0.85 * Math.cos(Math.PI / 4),
    y: 0.85 * Math.sin(Math.PI / 4),
  }
  // Inside the unrotated 2mm x 0.5mm box, but well off the rotated pad
  const offRotatedPad = { x: 0.9, y: 0 }

  expect(getHoveredPadIds(rotatedRect, onRotatedPad)).toEqual([
    "rotated_rect_pad",
  ])
  expect(getHoveredPadIds(rotatedRect, offRotatedPad)).toEqual([])
  expect(getHoveredPadIds(rotatedPill, onRotatedPad)).toEqual([
    "rotated_pill_pad",
  ])
  expect(getHoveredPadIds(rotatedPill, offRotatedPad)).toEqual([])
})
