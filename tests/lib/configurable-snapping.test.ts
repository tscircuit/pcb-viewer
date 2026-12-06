import { expect, test } from "bun:test"
import { compose, scale, translate } from "transformation-matrix"
import { findBestSnapPoint } from "../../src/components/DimensionOverlay"
import { createStore } from "../../src/global-store"

const transform = compose(translate(100, 100), scale(10, -10))

test("global store exposes configurable snapping enabled flag and clamped threshold", () => {
  const store = createStore()
  expect(store.getState().is_snapping_enabled).toBe(true)
  expect(store.getState().snap_threshold_px).toBe(16)

  store.getState().setIsSnappingEnabled(false)
  expect(store.getState().is_snapping_enabled).toBe(false)

  store.getState().setSnapThresholdPx(24)
  expect(store.getState().snap_threshold_px).toBe(24)

  store.getState().setSnapThresholdPx(-5)
  expect(store.getState().snap_threshold_px).toBe(0)

  store.getState().setSnapThresholdPx(200)
  expect(store.getState().snap_threshold_px).toBe(64)

  store.getState().setSnapThresholdPx(Number.NaN)
  expect(store.getState().snap_threshold_px).toBe(64)

  const disabledStore = createStore({ is_snapping_enabled: false })
  expect(disabledStore.getState().is_snapping_enabled).toBe(false)
})

test("findBestSnapPoint respects enabled flag and configurable thresholdPx", () => {
  // Snap target at world (0, 0) -> screen (100, 100)
  // Cursor at world (1, 0) -> screen (110, 100), exactly 10px away.
  const screenSnappingPoints = [
    {
      id: "origin-0",
      point: { x: 0, y: 0 },
      screenPoint: { x: 100, y: 100 },
    },
  ]

  expect(
    findBestSnapPoint({
      rwPoint: { x: 1, y: 0 },
      screenSnappingPoints,
      transform,
      enabled: false,
      thresholdPx: 16,
    }),
  ).toEqual({ point: { x: 1, y: 0 }, id: null })

  expect(
    findBestSnapPoint({
      rwPoint: { x: 1, y: 0 },
      screenSnappingPoints,
      transform,
      enabled: true,
      thresholdPx: 16,
    }),
  ).toEqual({ point: { x: 0, y: 0 }, id: "origin-0" })

  expect(
    findBestSnapPoint({
      rwPoint: { x: 1, y: 0 },
      screenSnappingPoints,
      transform,
      enabled: true,
      thresholdPx: 6,
    }),
  ).toEqual({ point: { x: 1, y: 0 }, id: null })

  expect(
    findBestSnapPoint({
      rwPoint: { x: 0, y: 0 },
      screenSnappingPoints,
      transform,
      enabled: true,
      thresholdPx: 0,
    }),
  ).toEqual({ point: { x: 0, y: 0 }, id: null })
})
