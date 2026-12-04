import type { AnyCircuitElement } from "circuit-json"
import { normalizePcbPanelElement } from "./normalize-pcb-panel-element"

export function normalizePcbPanelElements(
  elements: AnyCircuitElement[],
): AnyCircuitElement[] {
  let changed = false
  const nextElements = elements.map((element) => {
    if (element.type !== "pcb_panel") return element
    const normalizedPanel = normalizePcbPanelElement(element, elements)
    if (normalizedPanel !== element) {
      changed = true
    }
    return normalizedPanel
  })
  return changed ? nextElements : elements
}
