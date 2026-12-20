import type {
  AnyCircuitElement,
  PcbComponent,
  PcbConnectorNotInAccessibleOrientationWarning,
  PcbManualEditConflictWarning,
  SourcePartNotFoundWarning,
} from "circuit-json"

export type HighlightablePcbWarning =
  | PcbManualEditConflictWarning
  | PcbConnectorNotInAccessibleOrientationWarning
  | SourcePartNotFoundWarning

export const isHighlightablePcbWarning = (
  element: AnyCircuitElement,
): element is HighlightablePcbWarning =>
  element.type === "pcb_manual_edit_conflict_warning" ||
  element.type === "pcb_connector_not_in_accessible_orientation_warning" ||
  element.type === "source_part_not_found_warning"

export const getPcbWarningHighlightLabel = (
  warning: HighlightablePcbWarning,
): string => {
  if (warning.type === "pcb_connector_not_in_accessible_orientation_warning") {
    return `Connector faces ${warning.facing_direction}; expected ${warning.recommended_facing_direction}`
  }

  if (warning.type === "source_part_not_found_warning") {
    const isFetchFailure = /failed to fetch/i.test(warning.message)
    const partRef =
      warning.part_name?.trim() ||
      warning.supplier_part_number?.trim() ||
      warning.manufacturer_part_number?.trim() ||
      warning.message.match(/searching for "([^"]+)"/i)?.[1]?.trim() ||
      warning.message.match(/\bname="\.?([^"]+)"/)?.[1]?.trim()
    const baseLabel = isFetchFailure ? "Part fetch failed" : "Part not found"
    return partRef ? `${baseLabel} (${partRef})` : baseLabel
  }

  return "Manual Edit Conflict"
}

export interface PcbWarningComponentIndex<
  TComponent extends Pick<
    PcbComponent,
    "pcb_component_id" | "source_component_id"
  > = PcbComponent,
> {
  pcbComponentById: Map<string, TComponent>
  pcbComponentBySourceId: Map<string, TComponent>
}

export const findPcbWarningComponent = <
  TComponent extends Pick<
    PcbComponent,
    "pcb_component_id" | "source_component_id"
  >,
>(
  warning: HighlightablePcbWarning,
  index: PcbWarningComponentIndex<TComponent>,
): TComponent | undefined => {
  if ("pcb_component_id" in warning && warning.pcb_component_id) {
    const byPcbId = index.pcbComponentById.get(warning.pcb_component_id)
    if (byPcbId) return byPcbId
  }

  if ("source_component_id" in warning && warning.source_component_id) {
    return index.pcbComponentBySourceId.get(warning.source_component_id)
  }

  return undefined
}
