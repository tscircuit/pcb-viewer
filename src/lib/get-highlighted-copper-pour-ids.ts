import type { AnyCircuitElement } from "circuit-json"
import type { ConnectivityMap } from "circuit-json-to-connectivity-map"
import { getElementNetId } from "./x-ray-net"

/** Pours have no interaction primitives, so resolve their highlights electrically. */
export function getHighlightedCopperPourIds(
  elements: AnyCircuitElement[],
  highlightedNetElementIds: string[],
  connectivityMap: ConnectivityMap,
): string[] {
  if (highlightedNetElementIds.length === 0) return []
  const highlightedIdSet = new Set(highlightedNetElementIds)
  const netIds = new Set<string>()
  for (const id of highlightedIdSet) {
    const netId = connectivityMap.getNetConnectedToId(id)
    if (netId) netIds.add(netId)
  }
  for (const element of elements) {
    if (
      element.type === "pcb_copper_pour" &&
      (highlightedIdSet.has(element.pcb_copper_pour_id) ||
        (element.source_net_id && highlightedIdSet.has(element.source_net_id)))
    ) {
      const netId = getElementNetId(element, connectivityMap)
      if (netId) netIds.add(netId)
    }
  }
  return elements.flatMap((element) => {
    if (element.type !== "pcb_copper_pour") return []
    const netId = getElementNetId(element, connectivityMap)
    return netId && netIds.has(netId) ? [element.pcb_copper_pour_id] : []
  })
}
