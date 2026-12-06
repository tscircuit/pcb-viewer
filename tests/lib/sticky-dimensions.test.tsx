import { expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { compose, scale, translate } from "transformation-matrix"
import {
  StickyDimensionArrow,
  pinStickyDimension,
  removeStickyDimension,
} from "../../src/components/DimensionOverlay"
import { createStore } from "../../src/global-store"

test("global store exposes sticky dimension arrows preference with false default", () => {
  const store = createStore()
  expect(store.getState().is_sticky_dimensions_enabled).toBe(false)

  store.getState().setIsStickyDimensionsEnabled(true)
  expect(store.getState().is_sticky_dimensions_enabled).toBe(true)

  const enabledStore = createStore({ is_sticky_dimensions_enabled: true })
  expect(enabledStore.getState().is_sticky_dimensions_enabled).toBe(true)
})

test("pinStickyDimension and removeStickyDimension manage multiple pinned arrows cleanly", () => {
  // Degenerate zero-length measurement is not pinned
  const empty = pinStickyDimension([], { x: 1, y: 2 }, { x: 1, y: 2 })
  expect(empty).toHaveLength(0)

  const first = pinStickyDimension([], { x: 0, y: 0 }, { x: 10, y: 5 })
  expect(first).toHaveLength(1)
  expect(first[0].start).toEqual({ x: 0, y: 0 })
  expect(first[0].end).toEqual({ x: 10, y: 5 })

  const second = pinStickyDimension(first, { x: -2, y: 3 }, { x: 4, y: 3 })
  expect(second).toHaveLength(2)
  expect(second[0].id).not.toBe(second[1].id)

  const afterRemove = removeStickyDimension(second, first[0].id)
  expect(afterRemove).toHaveLength(1)
  expect(afterRemove[0].id).toBe(second[1].id)
})

test("StickyDimensionArrow projects world coordinates through transform and renders labels", () => {
  const transform = compose(translate(200, 150), scale(10, -10))
  const html = renderToStaticMarkup(
    <StickyDimensionArrow
      dimension={{ id: "sticky-1", start: { x: 0, y: 0 }, end: { x: 3, y: 4 } }}
      transform={transform}
      containerWidth={800}
      containerHeight={600}
      onRemove={() => {}}
    />,
  )

  expect(html).toContain('x1="200"')
  expect(html).toContain('y1="150"')
  expect(html).toContain('x2="230"')
  expect(html).toContain('y2="110"')
  expect(html).toContain("3.00")
  expect(html).toContain("4.00")
  expect(html).toContain("5.00")
  expect(html).toContain("data-sticky-dimension-remove")
})
