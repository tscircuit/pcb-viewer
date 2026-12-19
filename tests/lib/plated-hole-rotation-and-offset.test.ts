import { expect, mock, test } from "bun:test"
import "bun-match-svg"
import type {
  PcbHoleCircularWithRectPad,
  PcbHolePillWithRectPad,
  PcbHoleRotatedPillWithRectPad,
  PcbPlatedHoleOval,
} from "circuit-json"
import type { Circle, Oval, Pill, Rect } from "../../src/lib/types"
import { Drawer, LAYER_NAME_TO_COLOR } from "../../src/lib/Drawer"
import colors from "../../src/lib/colors"
import { convertElementToPrimitives } from "../../src/lib/convert-element-to-primitive"
import { drawPrimitive } from "../../src/lib/draw-primitives"
import { getPrimitiveBoundingBox } from "../../src/lib/util/get-primitive-bounding-box"
import { getPrimitiveSnapPoints } from "../../src/lib/util/get-primitive-snap-points"

const rotatedOvalHole: PcbPlatedHoleOval = {
  type: "pcb_plated_hole",
  pcb_plated_hole_id: "plated_oval_30",
  shape: "oval",
  x: -9,
  y: 0,
  outer_width: 4.0,
  outer_height: 2.0,
  hole_width: 2.4,
  hole_height: 1.0,
  ccw_rotation: 30,
  layers: ["top", "bottom"],
}

const rotatedCircularRectPadHole: PcbHoleCircularWithRectPad = {
  type: "pcb_plated_hole",
  pcb_plated_hole_id: "plated_circ_rect_45",
  shape: "circular_hole_with_rect_pad",
  hole_shape: "circle",
  pad_shape: "rect",
  x: -3,
  y: 0,
  hole_diameter: 1.0,
  rect_pad_width: 4.0,
  rect_pad_height: 2.0,
  rect_ccw_rotation: 45,
  hole_offset_x: 0.6,
  hole_offset_y: 0.2,
  layers: ["top", "bottom"],
}

const offsetPillRectPadHole: PcbHolePillWithRectPad = {
  type: "pcb_plated_hole",
  pcb_plated_hole_id: "plated_pill_rect_offset",
  shape: "pill_hole_with_rect_pad",
  hole_shape: "pill",
  pad_shape: "rect",
  x: 3,
  y: 0,
  hole_width: 2.0,
  hole_height: 0.8,
  rect_pad_width: 4.2,
  rect_pad_height: 2.6,
  hole_offset_x: 0.75,
  hole_offset_y: -0.5,
  layers: ["top", "bottom"],
}

const offsetRotatedPillRectPadHole: PcbHoleRotatedPillWithRectPad = {
  type: "pcb_plated_hole",
  pcb_plated_hole_id: "plated_rot_pill_rect_offset",
  shape: "rotated_pill_hole_with_rect_pad",
  hole_shape: "rotated_pill",
  pad_shape: "rect",
  x: 9,
  y: 0,
  hole_width: 2.0,
  hole_height: 0.8,
  hole_ccw_rotation: 30,
  rect_pad_width: 4.2,
  rect_pad_height: 2.6,
  rect_ccw_rotation: 30,
  hole_offset_x: 0.8,
  hole_offset_y: 0.4,
  layers: ["top", "bottom"],
}

test("oval plated hole preserves ccw_rotation on pad and drill primitives", () => {
  const primitives = convertElementToPrimitives(rotatedOvalHole, [
    rotatedOvalHole,
  ])
  const pad = primitives.find(
    (p): p is Oval => p.pcb_drawing_type === "oval" && p.layer === "top",
  )!
  const drill = primitives.find(
    (p): p is Oval => p.pcb_drawing_type === "oval" && p.layer === "drill",
  )!

  expect(pad.ccw_rotation).toBe(30)
  expect(drill.ccw_rotation).toBe(30)

  const ellipse = mock<CanvasRenderingContext2D["ellipse"]>(() => {})
  const ctx = {
    beginPath() {},
    closePath() {},
    fill() {},
    ellipse,
  } as unknown as CanvasRenderingContext2D
  const drawer = new Drawer({})
  drawer.ctxLayerMap.drill = ctx
  drawer.transform = { a: 1, b: 0, c: 0, d: -1, e: 0, f: 0 }
  drawPrimitive(drawer, drill)

  const [, , , , cwRotationRadians] = ellipse.mock.calls[0]!
  expect(cwRotationRadians).toBeCloseTo(-Math.PI / 6, 6)

  const padBox = getPrimitiveBoundingBox(pad)!
  const expectedHalfW = Math.hypot(
    2 * Math.cos(Math.PI / 6),
    1 * Math.sin(Math.PI / 6),
  )
  const expectedHalfH = Math.hypot(
    2 * Math.sin(Math.PI / 6),
    1 * Math.cos(Math.PI / 6),
  )
  expect(padBox.minX).toBeCloseTo(-9 - expectedHalfW, 6)
  expect(padBox.maxX).toBeCloseTo(-9 + expectedHalfW, 6)
  expect(padBox.minY).toBeCloseTo(-expectedHalfH, 6)
  expect(padBox.maxY).toBeCloseTo(expectedHalfH, 6)

  expect(getPrimitiveSnapPoints(pad)).toContainEqual({
    anchor: "oval_right",
    point: {
      x: expect.closeTo(-9 + 2 * Math.cos(Math.PI / 6), 6),
      y: expect.closeTo(2 * Math.sin(Math.PI / 6), 6),
    },
  })
})

test("circular_hole_with_rect_pad preserves rect_ccw_rotation on pad primitives", () => {
  const primitives = convertElementToPrimitives(rotatedCircularRectPadHole, [
    rotatedCircularRectPadHole,
  ])
  const topPad = primitives.find(
    (p): p is Rect => p.pcb_drawing_type === "rect" && p.layer === "top",
  )!
  const bottomPad = primitives.find(
    (p): p is Rect => p.pcb_drawing_type === "rect" && p.layer === "bottom",
  )!
  const drill = primitives.find(
    (p): p is Circle => p.pcb_drawing_type === "circle" && p.layer === "drill",
  )!

  expect(topPad.ccw_rotation).toBe(45)
  expect(bottomPad.ccw_rotation).toBe(45)
  expect(drill.x).toBeCloseTo(-2.4, 6)
  expect(drill.y).toBeCloseTo(0.2, 6)

  const halfExtent = (4 / 2 + 2 / 2) * Math.SQRT1_2
  const padBox = getPrimitiveBoundingBox(topPad)!
  expect(padBox.minX).toBeCloseTo(-3 - halfExtent, 6)
  expect(padBox.maxX).toBeCloseTo(-3 + halfExtent, 6)
  expect(padBox.minY).toBeCloseTo(-halfExtent, 6)
  expect(padBox.maxY).toBeCloseTo(halfExtent, 6)
})

test("pill_hole_with_rect_pad applies hole_offset_x and hole_offset_y to drill primitive", () => {
  const primitives = convertElementToPrimitives(offsetPillRectPadHole, [
    offsetPillRectPadHole,
  ])
  const drill = primitives.find(
    (p): p is Pill => p.pcb_drawing_type === "pill" && p.layer === "drill",
  )!

  expect(drill.x).toBeCloseTo(3.75, 6)
  expect(drill.y).toBeCloseTo(-0.5, 6)

  const drillBox = getPrimitiveBoundingBox(drill)!
  expect(drillBox.minX).toBeCloseTo(2.75, 6)
  expect(drillBox.maxX).toBeCloseTo(4.75, 6)
  expect(drillBox.minY).toBeCloseTo(-0.9, 6)
  expect(drillBox.maxY).toBeCloseTo(-0.1, 6)
})

test("rotated_pill_hole_with_rect_pad applies hole_offset_x and hole_offset_y to drill primitive", () => {
  const primitives = convertElementToPrimitives(offsetRotatedPillRectPadHole, [
    offsetRotatedPillRectPadHole,
  ])
  const topPad = primitives.find(
    (p): p is Rect => p.pcb_drawing_type === "rect" && p.layer === "top",
  )!
  const drill = primitives.find(
    (p): p is Pill => p.pcb_drawing_type === "pill" && p.layer === "drill",
  )!

  expect(topPad.ccw_rotation).toBe(30)
  expect(drill.ccw_rotation).toBe(30)
  expect(drill.x).toBeCloseTo(9.8, 6)
  expect(drill.y).toBeCloseTo(0.4, 6)

  const translate = mock<CanvasRenderingContext2D["translate"]>(() => {})
  const rotate = mock<CanvasRenderingContext2D["rotate"]>(() => {})
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    arc() {},
    fill() {},
    translate,
    rotate,
  } as unknown as CanvasRenderingContext2D
  const drawer = new Drawer({})
  drawer.ctxLayerMap.drill = ctx
  drawer.transform = { a: 1, b: 0, c: 0, d: -1, e: 0, f: 0 }
  drawPrimitive(drawer, drill)

  expect(translate.mock.calls[0]).toEqual([9.8, -0.4])
  expect(rotate.mock.calls[0]?.[0]).toBeCloseTo((330 * Math.PI) / 180, 6)
})

test("rotated and offset plated hole primitives match SVG snapshot", async () => {
  const elements = [
    rotatedOvalHole,
    rotatedCircularRectPadHole,
    offsetPillRectPadHole,
    offsetRotatedPillRectPadHole,
  ]
  const primitives = elements.flatMap((el) =>
    convertElementToPrimitives(el, elements),
  )

  const svgShapes = primitives
    .filter((p) => p.layer === "top" || p.layer === "drill")
    .map((p) => {
      const fill =
        p.layer === "drill"
          ? LAYER_NAME_TO_COLOR.drill
          : LAYER_NAME_TO_COLOR.top
      if (p.pcb_drawing_type === "oval") {
        const rot = p.ccw_rotation
          ? ` transform="rotate(${p.ccw_rotation} ${p.x} ${p.y})"`
          : ""
        return `<ellipse cx="${p.x}" cy="${p.y}" rx="${p.rX}" ry="${p.rY}"${rot} fill="${fill}"/>`
      }
      if (p.pcb_drawing_type === "rect") {
        const rot = p.ccw_rotation
          ? ` transform="rotate(${p.ccw_rotation} ${p.x} ${p.y})"`
          : ""
        return `<rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}"${rot} fill="${fill}"/>`
      }
      if (p.pcb_drawing_type === "circle") {
        return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${fill}"/>`
      }
      if (p.pcb_drawing_type === "pill") {
        const rot = p.ccw_rotation
          ? ` transform="rotate(${p.ccw_rotation} ${p.x} ${p.y})"`
          : ""
        return `<rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="${Math.min(p.w, p.h) / 2}"${rot} fill="${fill}"/>`
      }
      return ""
    })
    .join("\n    ")

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300" viewBox="-13 -4 26 8">
  <title>Rotated and offset plated hole primitives</title>
  <rect x="-13" y="-4" width="26" height="8" fill="${colors.board.background}"/>
  <g transform="scale(1 -1)">
    ${svgShapes}
  </g>
</svg>`

  await expect(svg).toMatchSvgSnapshot(import.meta.path)
})
