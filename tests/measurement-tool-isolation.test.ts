import { expect, test } from "bun:test"
import { fileURLToPath } from "node:url"
import { type Browser, type Locator, chromium } from "playwright"
import { createServer } from "vite"

test("arming Bounds in one viewer leaves the other viewer's measurement intact", async () => {
  const server = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  await server.listen()
  let browser: Browser | undefined
  try {
    browser = await chromium.launch({
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
        : {}),
    })
    const page = await browser.newPage({
      viewport: { width: 1040, height: 400 },
    })
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto(
      new URL(
        "tests/measurement-context-menu/multiple-viewers.html",
        server.resolvedUrls!.local[0],
      ).href,
    )

    await page.evaluate(() => {
      window.addEventListener("pcb-viewer:bounds-selected", (event) => {
        document.body.dataset.reportedBounds = JSON.stringify(
          (event as CustomEvent).detail,
        )
      })
    })
    const viewerA = page.getByTestId("viewer-a")
    const viewerB = page.getByTestId("viewer-b")
    const canvasA = viewerA.locator(".pcb-layer-top")
    const canvasB = viewerB.locator(".pcb-layer-top")
    await canvasA.waitFor()
    await canvasB.waitFor()

    const measureA = viewerA.getByText("📏", { exact: true })
    const measureB = viewerB.getByText("📏", { exact: true })
    await measureA.click()
    const boardA = (await canvasA.boundingBox())!
    await page.mouse.click(boardA.x + 120, boardA.y + 100)
    await page.mouse.click(boardA.x + 280, boardA.y + 200)
    const measurement = viewerA.locator('svg:has(marker[id="head"])')
    await measurement.waitFor()

    const boundsA = viewerA.getByText("Bounds", { exact: true })
    const boundsB = viewerB.getByText("Bounds", { exact: true })
    await boundsB.hover()
    expect(await measurement.isVisible()).toBe(true)
    await boundsB.click()
    expect(await measurement.isVisible()).toBe(true)
    const isArmed = (label: Locator) =>
      label.evaluate(
        (element) =>
          element.parentElement!.style.backgroundColor === "rgb(68, 68, 68)",
      )
    expect(await isArmed(boundsA)).toBe(false)
    expect(await isArmed(boundsB)).toBe(true)

    const box = (await canvasB.boundingBox())!
    await page.mouse.move(box.x + 150, box.y + 110)
    await page.mouse.down()
    await page.mouse.move(box.x + 300, box.y + 220, { steps: 6 })
    await page.mouse.up()
    const boundsText = await viewerB.getByTestId("bounds-b").textContent()
    expect(boundsText).toBeTruthy()
    expect(await viewerA.getByTestId("bounds-a").textContent()).toBe("")
    expect(
      await page.locator("body").getAttribute("data-reported-bounds"),
    ).toBe(boundsText)
    expect(await measurement.isVisible()).toBe(true)
    await measureA.click()
    expect(await isArmed(measureA)).toBe(true)
    expect(await isArmed(measureB)).toBe(false)
    expect(errors).toEqual([])
  } finally {
    await browser?.close()
    await server.close()
  }
}, 60_000)
