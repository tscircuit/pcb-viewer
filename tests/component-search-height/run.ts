import assert from "node:assert/strict"
import { chromium } from "playwright"

const build = await Bun.build({
  entrypoints: [new URL("./main.tsx", import.meta.url).pathname],
  target: "browser",
})
assert(build.success, build.logs.map(String).join("\n"))
const javascript = await build.outputs[0].text()
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    if (new URL(request.url).pathname === "/fixture.js") {
      return new Response(javascript, {
        headers: { "content-type": "text/javascript" },
      })
    }
    return new Response(
      `<!doctype html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        .host { display: flex; align-items: flex-start; gap: 8px;
          font: 12px/24px sans-serif; }
        .host button { display: inline-flex; align-items: center; }
      </style></head><body><div id="root"></div>
      <script type="module" src="/fixture.js"></script></body></html>`,
      {
        headers: { "content-type": "text/html" },
      },
    )
  },
})
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
})
try {
  const page = await browser.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  for (const width of [480, 1000]) {
    await page.setViewportSize({ width, height: 400 })
    await page.goto(server.url.href)
    const search = page.getByRole("button", { name: "Search components" })
    await search.waitFor()
    for (const lineHeight of [16, 24, 32]) {
      await page.locator(".host").evaluate((element, height) => {
        ;(element as HTMLElement).style.lineHeight = `${height}px`
      }, lineHeight)
      const buttonBox = (await search.boundingBox())!
      const referenceBox = (await page.getByTestId("reference").boundingBox())!
      assert(
        buttonBox.height >= referenceBox.height - 0.5,
        `search shrinks at width ${width}, line-height ${lineHeight}: ${buttonBox.height} < ${referenceBox.height}`,
      )
      console.log(
        JSON.stringify({
          width,
          lineHeight,
          search: buttonBox.height,
          reference: referenceBox.height,
        }),
      )
    }
    await search.click()
    await page.getByRole("combobox", { name: "Component name" }).waitFor()
    await page.keyboard.press("Escape")
    assert.equal(await search.getAttribute("aria-expanded"), "false")
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.stop(true)
}
