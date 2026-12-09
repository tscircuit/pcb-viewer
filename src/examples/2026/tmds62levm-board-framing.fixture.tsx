import type { AnyCircuitElement } from "circuit-json"
import { useState } from "react"
import { PCBViewer } from "../../PCBViewer"
import circuitJson from "../../../tests/fixtures/tmds62levm-off-board-notes.circuit.json"

export default function Tmds62levmBoardFraming() {
  const [width, setWidth] = useState(800)
  const nextWidth = width === 800 ? 375 : 800
  return (
    <>
      <button type="button" onClick={() => setWidth(nextWidth)}>
        Resize viewer to {nextWidth} px
      </button>
      <div style={{ width, maxWidth: "100%" }}>
        <PCBViewer
          circuitJson={circuitJson as AnyCircuitElement[]}
          height={600}
        />
      </div>
    </>
  )
}
