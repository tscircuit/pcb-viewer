import type { AnyCircuitElement } from "circuit-json"
import { useState } from "react"
import { createRoot } from "react-dom/client"
import { PCBViewer } from "../../src/index"

const circuitJson: AnyCircuitElement[] = [
  {
    type: "pcb_board",
    pcb_board_id: "board",
    center: { x: 0, y: 0 },
    material: "fr4",
    width: 30,
    height: 20,
    thickness: 1.6,
    num_layers: 2,
  },
]

function Board({ id }: { id: string }) {
  const [selection, setSelection] = useState("")
  return (
    <section data-testid={`viewer-${id}`} style={{ width: 500 }}>
      <PCBViewer
        circuitJson={circuitJson}
        height={300}
        renderer="canvas"
        onBoundsSelected={(bounds) => setSelection(JSON.stringify(bounds))}
      />
      <output data-testid={`bounds-${id}`}>{selection}</output>
    </section>
  )
}

createRoot(document.getElementById("root")!).render(
  <div style={{ display: "flex", gap: 16 }}>
    <Board id="a" />
    <Board id="b" />
  </div>,
)
