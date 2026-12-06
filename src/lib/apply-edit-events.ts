import { su, transformPCBElement } from "@tscircuit/circuit-json-util"
import type {
  EditPcbGroupLocationEvent,
  ManualEditEvent,
} from "@tscircuit/props"
import type {
  AnyCircuitElement,
  CircuitJson,
  PcbComponent,
  PcbGroup,
  PcbTraceHint,
  SourceGroup,
} from "circuit-json"
import { applyToPoint, translate } from "transformation-matrix"

export type PcbViewerEditEvent = ManualEditEvent | EditPcbGroupLocationEvent

function getParentSourceGroupId(sourceGroup: SourceGroup): string | undefined {
  if (!("parent_source_group_id" in sourceGroup)) return undefined
  return typeof sourceGroup.parent_source_group_id === "string"
    ? sourceGroup.parent_source_group_id
    : undefined
}

export function getDescendantSourceGroupIds(
  rootSourceGroupId: string,
  elements: AnyCircuitElement[],
): Set<string> {
  const childrenByParent = new Map<string, string[]>()
  for (const element of elements) {
    if (element.type !== "source_group") continue
    const parentId = getParentSourceGroupId(element)
    if (!parentId) continue
    const children = childrenByParent.get(parentId) ?? []
    children.push(element.source_group_id)
    childrenByParent.set(parentId, children)
  }

  const result = new Set<string>([rootSourceGroupId])
  const queue = [rootSourceGroupId]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const child of childrenByParent.get(current) ?? []) {
      if (result.has(child)) continue
      result.add(child)
      queue.push(child)
    }
  }
  return result
}

export function getMovablePcbGroupForComponent(
  pcbComponent: PcbComponent,
  elements: AnyCircuitElement[],
): PcbGroup | null {
  if (!pcbComponent.pcb_group_id) return null

  const pcbGroup = elements.find(
    (e): e is PcbGroup =>
      e.type === "pcb_group" && e.pcb_group_id === pcbComponent.pcb_group_id,
  )
  if (!pcbGroup || !pcbGroup.source_group_id) return null

  const isBoardGroup = elements.some(
    (e) =>
      e.type === "pcb_board" &&
      "source_group_id" in e &&
      e.source_group_id === pcbGroup.source_group_id,
  )
  if (isBoardGroup) return null

  const sourceGroup = elements.find(
    (e): e is SourceGroup =>
      e.type === "source_group" &&
      e.source_group_id === pcbGroup.source_group_id,
  )
  if (!sourceGroup || !getParentSourceGroupId(sourceGroup)) return null

  return pcbGroup
}

export function getPcbGroupBounds(
  pcbGroup: PcbGroup,
  elements: AnyCircuitElement[],
): { center: { x: number; y: number }; width: number; height: number } {
  if (
    pcbGroup.center &&
    typeof pcbGroup.width === "number" &&
    pcbGroup.width > 0 &&
    typeof pcbGroup.height === "number" &&
    pcbGroup.height > 0
  ) {
    return {
      center: pcbGroup.center,
      width: pcbGroup.width,
      height: pcbGroup.height,
    }
  }

  const sourceGroupIds = pcbGroup.source_group_id
    ? getDescendantSourceGroupIds(pcbGroup.source_group_id, elements)
    : new Set<string>()
  const groupIds = new Set<string>([pcbGroup.pcb_group_id])
  for (const element of elements) {
    if (
      element.type === "pcb_group" &&
      element.source_group_id &&
      sourceGroupIds.has(element.source_group_id)
    ) {
      groupIds.add(element.pcb_group_id)
    }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const element of elements) {
    if (
      element.type !== "pcb_component" ||
      !element.pcb_group_id ||
      !groupIds.has(element.pcb_group_id)
    ) {
      continue
    }
    minX = Math.min(minX, element.center.x - element.width / 2)
    maxX = Math.max(maxX, element.center.x + element.width / 2)
    minY = Math.min(minY, element.center.y - element.height / 2)
    maxY = Math.max(maxY, element.center.y + element.height / 2)
  }

  if (minX !== Infinity && maxX !== -Infinity) {
    return {
      center: pcbGroup.center ?? {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
      },
      width: maxX - minX,
      height: maxY - minY,
    }
  }

  return {
    center: pcbGroup.center ?? { x: 0, y: 0 },
    width: pcbGroup.width ?? 0,
    height: pcbGroup.height ?? 0,
  }
}

export function applyEditEvents({
  circuitJson,
  editEvents,
}: {
  circuitJson: CircuitJson
  editEvents: PcbViewerEditEvent[]
}): CircuitJson {
  if (editEvents.length === 0) return circuitJson

  let editedCircuitJson = structuredClone(circuitJson)

  for (const editEvent of editEvents) {
    if (editEvent.edit_event_type === "edit_pcb_component_location") {
      const pcbComponent = su(editedCircuitJson).pcb_component.get(
        editEvent.pcb_component_id,
      )
      const isAlreadyAtEditedCenter =
        pcbComponent?.center.x === editEvent.new_center.x &&
        pcbComponent.center.y === editEvent.new_center.y
      if (isAlreadyAtEditedCenter) continue

      const pcbToEditedPcbTransform = translate(
        editEvent.new_center.x - editEvent.original_center.x,
        editEvent.new_center.y - editEvent.original_center.y,
      )
      editedCircuitJson = editedCircuitJson.map((element) =>
        "pcb_component_id" in element &&
        element.pcb_component_id === editEvent.pcb_component_id
          ? transformPCBElement(element, pcbToEditedPcbTransform)
          : element,
      )
      continue
    }

    if (editEvent.edit_event_type === "edit_pcb_group_location") {
      const pcbGroup = editedCircuitJson.find(
        (element): element is PcbGroup =>
          element.type === "pcb_group" &&
          element.pcb_group_id === editEvent.pcb_group_id,
      )
      if (!pcbGroup) continue

      const isAlreadyAtEditedCenter =
        pcbGroup.center?.x === editEvent.new_center.x &&
        pcbGroup.center?.y === editEvent.new_center.y
      if (isAlreadyAtEditedCenter) continue

      const pcbToEditedPcbTransform = translate(
        editEvent.new_center.x - editEvent.original_center.x,
        editEvent.new_center.y - editEvent.original_center.y,
      )

      const movedSourceGroupIds = pcbGroup.source_group_id
        ? getDescendantSourceGroupIds(
            pcbGroup.source_group_id,
            editedCircuitJson,
          )
        : new Set<string>()
      const movedPcbGroupIds = new Set<string>([editEvent.pcb_group_id])
      for (const element of editedCircuitJson) {
        if (
          element.type === "pcb_group" &&
          element.source_group_id &&
          movedSourceGroupIds.has(element.source_group_id)
        ) {
          movedPcbGroupIds.add(element.pcb_group_id)
        }
      }

      const movedSourceComponentIds = new Set<string>()
      for (const element of editedCircuitJson) {
        if (
          element.type === "source_component" &&
          "source_group_id" in element &&
          typeof element.source_group_id === "string" &&
          movedSourceGroupIds.has(element.source_group_id)
        ) {
          movedSourceComponentIds.add(element.source_component_id)
        }
      }

      const movedPcbComponentIds = new Set<string>()
      for (const element of editedCircuitJson) {
        if (
          element.type === "pcb_group" &&
          movedPcbGroupIds.has(element.pcb_group_id)
        ) {
          for (const componentId of element.pcb_component_ids ?? []) {
            movedPcbComponentIds.add(componentId)
          }
        } else if (
          element.type === "pcb_component" &&
          ((element.pcb_group_id &&
            movedPcbGroupIds.has(element.pcb_group_id)) ||
            movedSourceComponentIds.has(element.source_component_id))
        ) {
          movedPcbComponentIds.add(element.pcb_component_id)
        }
      }

      editedCircuitJson = editedCircuitJson.map((element) => {
        if (
          element.type === "pcb_group" &&
          movedPcbGroupIds.has(element.pcb_group_id)
        ) {
          const transformedCenter = applyToPoint(
            pcbToEditedPcbTransform,
            element.center,
          )
          const transformedAnchor = element.anchor_position
            ? applyToPoint(pcbToEditedPcbTransform, element.anchor_position)
            : undefined
          return {
            ...element,
            center: transformedCenter,
            ...(transformedAnchor !== undefined
              ? { anchor_position: transformedAnchor }
              : {}),
          }
        }

        const belongsToMovedGroup =
          "pcb_group_id" in element &&
          typeof element.pcb_group_id === "string" &&
          movedPcbGroupIds.has(element.pcb_group_id)
        const belongsToMovedComponent =
          "pcb_component_id" in element &&
          typeof element.pcb_component_id === "string" &&
          movedPcbComponentIds.has(element.pcb_component_id)

        if (
          (belongsToMovedGroup || belongsToMovedComponent) &&
          (element.type.startsWith("pcb_") || element.type === "cad_component")
        ) {
          return transformPCBElement(element, pcbToEditedPcbTransform)
        }

        return element
      })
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
