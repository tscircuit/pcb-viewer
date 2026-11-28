import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import {
  createPrimitiveSpatialIndex,
  getPrimitivesNearPoint,
} from "../../src/lib/primitive-spatial-index"
import type { PolygonWithArcs } from "../../src/lib/types"
import { getPrimitiveBoundingBox } from "../../src/lib/util/get-primitive-bounding-box"

test("includes bulge arc extrema in polygon_with_arcs bounds and spatial queries", () => {
  const circularPour: PolygonWithArcs = {
    _pcb_drawing_object_id: "circular_pour",
    pcb_drawing_type: "polygon_with_arcs",
    layer: "top",
    brep_shape: {
      outer_ring: {
        vertices: [
          { x: -10, y: 0, bulge: 1 },
          { x: 10, y: 0, bulge: 1 },
        ],
      },
    },
  }

  const bounds = getPrimitiveBoundingBox(circularPour)
  expect(bounds?.minX).toBeCloseTo(-10, 6)
  expect(bounds?.maxX).toBeCloseTo(10, 6)
  expect(bounds?.minY).toBeCloseTo(-10, 6)
  expect(bounds?.maxY).toBeCloseTo(10, 6)

  const boxWidth = Math.round((bounds?.maxX ?? 0) - (bounds?.minX ?? 0))
  const boxHeight = Math.round((bounds?.maxY ?? 0) - (bounds?.minY ?? 0))
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="-14 -14 28 28">',
    "  <title>After fix: bulge arc extrema included in polygon_with_arcs primitive bounding box</title>",
    '  <rect x="-14" y="-14" width="28" height="28" fill="#1a1a1a"/>',
    '  <path d="M -10 0 A 10 10 0 0 0 10 0 A 10 10 0 0 0 -10 0 Z" fill="#e5534b" fill-opacity="0.75"/>',
    `  <rect x="${Math.round(bounds?.minX ?? 0)}" y="${Math.round(-(bounds?.maxY ?? 0))}" width="${boxWidth}" height="${boxHeight}" fill="none" stroke="#00e5ff" stroke-width="0.35" stroke-dasharray="0.8 0.5"/>`,
    '  <circle cx="0" cy="8" r="0.6" fill="#00e676"/>',
    "</svg>",
  ].join("\n")
  const expectedSnapshot = readFileSync(
    new URL(
      "./__snapshots__/brep-primitive-bounding-box.snap.svg",
      import.meta.url,
    ),
    "utf8",
  ).trim()
  expect(svg).toBe(expectedSnapshot)

  const spatialIndex = createPrimitiveSpatialIndex([circularPour])
  expect(
    getPrimitivesNearPoint({
      point: { x: 0, y: -8 },
      realToScreenScale: 40,
      spatialIndex,
    }),
  ).toEqual([circularPour])
})
