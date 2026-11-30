import { su, transformPCBElement } from "@tscircuit/circuit-json-util"
import type { ManualEditEvent } from "@tscircuit/props"
import type { CircuitJson, PcbTraceHint } from "circuit-json"
import { translate } from "transformation-matrix"

export function applyEditEvents({
  circuitJson,
  editEvents,
}: {
  circuitJson: CircuitJson
  editEvents: ManualEditEvent[]
}): CircuitJson {
  if (editEvents.length === 0) return circuitJson

  let editedCircuitJson = structuredClone(circuitJson)

  for (const [eventIndex, editEvent] of editEvents.entries()) {
    if (editEvent.edit_event_type === "edit_pcb_component_location") {
      let isSupersededLocationEdit = false
      for (const laterEvent of editEvents.slice(eventIndex + 1)) {
        if (laterEvent.edit_event_type === "edit_pcb_trace_hint") break
        if (
          laterEvent.edit_event_type === "edit_pcb_component_location" &&
          laterEvent.pcb_component_id === editEvent.pcb_component_id
        ) {
          isSupersededLocationEdit = true
          break
        }
      }
      if (isSupersededLocationEdit) continue

      const pcbComponent = su(editedCircuitJson).pcb_component.get(
        editEvent.pcb_component_id,
      )
      const currentCenter = pcbComponent?.center ?? editEvent.original_center
      const isAlreadyAtEditedCenter =
        currentCenter.x === editEvent.new_center.x &&
        currentCenter.y === editEvent.new_center.y
      if (isAlreadyAtEditedCenter) continue

      const pcbToEditedPcbTransform = translate(
        editEvent.new_center.x - currentCenter.x,
        editEvent.new_center.y - currentCenter.y,
      )
      editedCircuitJson = editedCircuitJson.map((element) =>
        "pcb_component_id" in element &&
        element.pcb_component_id === editEvent.pcb_component_id
          ? transformPCBElement(element, pcbToEditedPcbTransform)
          : element,
      )
      continue
    }

    if (editEvent.edit_event_type === "edit_schematic_component_location") {
      editedCircuitJson = editedCircuitJson.map((element) =>
        element.type === "schematic_component" &&
        element.schematic_component_id === editEvent.schematic_component_id
          ? { ...element, center: editEvent.new_center }
          : element,
      )
      continue
    }

    if (editEvent.edit_event_type !== "edit_pcb_trace_hint") continue
    if (!editEvent.pcb_trace_hint_id) continue

    const pcbTraceHint = su(editedCircuitJson).pcb_trace_hint.get(
      editEvent.pcb_trace_hint_id,
    )
    if (pcbTraceHint) {
      editedCircuitJson = editedCircuitJson.map((element) =>
        element.type === "pcb_trace_hint" &&
        element.pcb_trace_hint_id === editEvent.pcb_trace_hint_id
          ? { ...element, route: editEvent.route }
          : element,
      )
      continue
    }

    const pcbPort = su(editedCircuitJson).pcb_port.get(editEvent.pcb_port_id)
    if (!pcbPort?.pcb_component_id) continue

    const newPcbTraceHint: PcbTraceHint = {
      type: "pcb_trace_hint",
      pcb_trace_hint_id: editEvent.pcb_trace_hint_id,
      route: editEvent.route,
      pcb_port_id: editEvent.pcb_port_id,
      pcb_component_id: pcbPort.pcb_component_id,
    }
    editedCircuitJson = editedCircuitJson
      .filter(
        (element) =>
          element.type !== "pcb_trace_hint" ||
          element.pcb_port_id !== editEvent.pcb_port_id,
      )
      .concat(newPcbTraceHint)
  }

  return editedCircuitJson
}
