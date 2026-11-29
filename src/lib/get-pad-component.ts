import { cju } from "@tscircuit/circuit-json-util"
import type { AnyCircuitElement } from "circuit-json"

/** Stable identity for hosts to locate the component in their schematic. */
export interface ViewSchematicComponentEvent {
  source_component_id: string
  pcb_component_id: string
  refdes: string
}

export interface PadComponent extends ViewSchematicComponentEvent {
  manufacturer_part_number?: string
}

export const getPadComponent = (
  pad: AnyCircuitElement | undefined,
  elements: AnyCircuitElement[],
): PadComponent | undefined => {
  if (pad?.type !== "pcb_smtpad" && pad?.type !== "pcb_plated_hole") return
  const db = cju(elements)
  const pcbPort = pad.pcb_port_id ? db.pcb_port.get(pad.pcb_port_id) : null
  const pcbComponentId = pad.pcb_component_id ?? pcbPort?.pcb_component_id
  if (!pcbComponentId) return
  const pcbComponent = db.pcb_component.get(pcbComponentId)
  if (!pcbComponent) return
  const sourcePort = pcbPort?.source_port_id
    ? db.source_port.get(pcbPort.source_port_id)
    : null
  const sourceComponentId =
    pcbComponent.source_component_id ?? sourcePort?.source_component_id
  if (!sourceComponentId) return
  const sourceComponent = db.source_component.get(sourceComponentId)
  if (!sourceComponent) return
  return {
    source_component_id: sourceComponent.source_component_id,
    pcb_component_id: pcbComponent.pcb_component_id,
    refdes: sourceComponent.name,
    manufacturer_part_number: sourceComponent.manufacturer_part_number,
  }
}
