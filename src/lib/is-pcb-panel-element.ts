import type { AnyCircuitElement, PcbPanel } from "circuit-json"

export function isPcbPanelElement(
  element: AnyCircuitElement,
): element is PcbPanel {
  return element.type === "pcb_panel"
}
