import { expect } from "bun:test"
import type { Page } from "playwright"

export async function expectBoardFraming(
  page: Page,
  expected: { width: number; height: number },
  viewportWidth = 800,
) {
  await page.waitForFunction(
    (expected) => {
      const bounds = window.pcbViewportTest.getPaintedBoardBounds()
      return (
        bounds &&
        Math.abs((bounds.minX + bounds.maxX) / 2 - expected.viewportWidth / 2) <
          2 &&
        Math.abs((bounds.minY + bounds.maxY) / 2 - 300) < 2 &&
        // Painted bounds include the outline stroke and antialiasing.
        Math.abs(bounds.maxX - bounds.minX - expected.width) < 4 &&
        Math.abs(bounds.maxY - bounds.minY - expected.height) < 4
      )
    },
    { ...expected, viewportWidth },
  )
  const bounds = await page.evaluate(() =>
    window.pcbViewportTest.getPaintedBoardBounds(),
  )
  expect(bounds).not.toBeNull()
  expect(bounds!.minX).toBeGreaterThan(0)
  expect(bounds!.minY).toBeGreaterThan(0)
  expect(bounds!.maxX).toBeLessThan(viewportWidth)
  expect(bounds!.maxY).toBeLessThan(600)
}
