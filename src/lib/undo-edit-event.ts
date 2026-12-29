import { su } from "@tscircuit/circuit-json-util"
import type { ManualEditEvent } from "@tscircuit/props"
import type { AnyCircuitElement, CircuitJson, PcbComponent } from "circuit-json"
import { applyEditEvents } from "./apply-edit-events"

export const SYNTHETIC_UNDO_ID_PREFIX = "undo_edit_event_"

const COORD_EPSILON = 1e-6

const approxEqualPoint = (
  a: { x: number; y: number } | undefined,
  b: { x: number; y: number } | undefined,
): boolean => {
  if (!a || !b) return false
  return (
    Math.abs(a.x - b.x) <= COORD_EPSILON && Math.abs(a.y - b.y) <= COORD_EPSILON
  )
}

export interface CompletedComponentMoveEntry {
  edit_event_id: string
  pcb_component_id: string
  source_component_id?: string
  source_component_name?: string
  original_center: { x: number; y: number }
  new_center: { x: number; y: number }
}

export const isSyntheticUndoEditEvent = (event: ManualEditEvent): boolean =>
  typeof event.edit_event_id === "string" &&
  event.edit_event_id.startsWith(SYNTHETIC_UNDO_ID_PREFIX)

export const isZeroDeltaComponentMove = (event: ManualEditEvent): boolean =>
  event.edit_event_type === "edit_pcb_component_location" &&
  approxEqualPoint(event.original_center, event.new_center)

export const createCompletedComponentMoveEntry = ({
  event,
  circuitJson,
}: {
  event: ManualEditEvent
  circuitJson?: AnyCircuitElement[]
}): CompletedComponentMoveEntry | null => {
  if (
    event.edit_event_type !== "edit_pcb_component_location" ||
    event.in_progress ||
    isSyntheticUndoEditEvent(event) ||
    isZeroDeltaComponentMove(event)
  ) {
    return null
  }

  let sourceComponentId: string | undefined
  let sourceComponentName: string | undefined

  if (circuitJson) {
    const pcbComponent = circuitJson.find(
      (el): el is PcbComponent =>
        el.type === "pcb_component" &&
        el.pcb_component_id === event.pcb_component_id,
    )
    sourceComponentId = pcbComponent?.source_component_id
    if (sourceComponentId) {
      const sourceComponent = su(
        circuitJson as CircuitJson,
      ).source_component.get(sourceComponentId)
      sourceComponentName = sourceComponent?.name
    }
  }

  return {
    edit_event_id: event.edit_event_id,
    pcb_component_id: event.pcb_component_id,
    source_component_id: sourceComponentId,
    source_component_name: sourceComponentName,
    original_center: {
      x: event.original_center.x,
      y: event.original_center.y,
    },
    new_center: {
      x: event.new_center.x,
      y: event.new_center.y,
    },
  }
}

const findPcbComponentForMoveEntry = (
  circuitJson: AnyCircuitElement[],
  entry: CompletedComponentMoveEntry,
): PcbComponent | undefined => {
  const byPcbId = circuitJson.find(
    (el): el is PcbComponent =>
      el.type === "pcb_component" &&
      el.pcb_component_id === entry.pcb_component_id,
  )
  if (byPcbId) return byPcbId

  if (entry.source_component_id) {
    const bySourceId = circuitJson.find(
      (el): el is PcbComponent =>
        el.type === "pcb_component" &&
        el.source_component_id === entry.source_component_id,
    )
    if (bySourceId) return bySourceId
  }

  if (entry.source_component_name) {
    const matchingSource = circuitJson.find(
      (el) =>
        el.type === "source_component" &&
        "name" in el &&
        el.name === entry.source_component_name,
    )
    if (matchingSource && "source_component_id" in matchingSource) {
      return circuitJson.find(
        (el): el is PcbComponent =>
          el.type === "pcb_component" &&
          el.source_component_id === matchingSource.source_component_id,
      )
    }
  }

  return undefined
}

/**
 * Removes the most recent completed non-synthetic edit event (along with any
 * trailing zero-delta component clicks), leaving in-progress drags untouched.
 */
export const undoLastEditEvent = (
  editEvents: ManualEditEvent[],
): ManualEditEvent[] => {
  if (editEvents.length === 0) return editEvents

  const filtered: ManualEditEvent[] = []
  let removedTarget = false

  for (let i = editEvents.length - 1; i >= 0; i--) {
    const ev = editEvents[i]
    if (!ev) continue
    if (!removedTarget && !ev.in_progress && !isSyntheticUndoEditEvent(ev)) {
      if (isZeroDeltaComponentMove(ev)) {
        continue
      }
      removedTarget = true
      continue
    }
    filtered.push(ev)
  }

  if (!removedTarget) return editEvents
  filtered.reverse()
  return filtered
}

export const applyUndoToEditState = ({
  circuitJson,
  editEvents,
  completedMoves,
}: {
  circuitJson: AnyCircuitElement[]
  editEvents: ManualEditEvent[]
  completedMoves: CompletedComponentMoveEntry[]
}): {
  didUndo: boolean
  nextEditEvents: ManualEditEvent[]
  nextCompletedMoves: CompletedComponentMoveEntry[]
} => {
  const workingEvents = editEvents.filter(
    (ev) => !(!ev.in_progress && isZeroDeltaComponentMove(ev)),
  )

  // Check if the most recent completed event in editEvents is a non-component edit
  // (e.g. trace hint or schematic move) that came after the latest recorded component move.
  for (let i = workingEvents.length - 1; i >= 0; i--) {
    const ev = workingEvents[i]
    if (!ev) continue
    if (ev.in_progress || isSyntheticUndoEditEvent(ev)) continue
    if (ev.edit_event_type !== "edit_pcb_component_location") {
      const nextEditEvents = [
        ...workingEvents.slice(0, i),
        ...workingEvents.slice(i + 1),
      ]
      return {
        didUndo: true,
        nextEditEvents,
        nextCompletedMoves: completedMoves,
      }
    }
    break
  }

  if (completedMoves.length > 0) {
    const renderedElements = applyEditEvents({
      circuitJson: circuitJson as CircuitJson,
      editEvents: workingEvents,
    })

    for (let idx = completedMoves.length - 1; idx >= 0; idx--) {
      const entry = completedMoves[idx]
      if (!entry) continue
      const existsInEditEvents = workingEvents.some(
        (ev) => ev.edit_event_id === entry.edit_event_id,
      )
      const renderedComponent = findPcbComponentForMoveEntry(
        renderedElements,
        entry,
      )

      if (
        !existsInEditEvents &&
        (!renderedComponent ||
          !approxEqualPoint(renderedComponent.center, entry.new_center))
      ) {
        // Stale entry (e.g. circuit switched or host externally reset component).
        continue
      }

      const nextCompletedMoves = completedMoves.slice(0, idx)
      const baseComponent = findPcbComponentForMoveEntry(circuitJson, entry)
      const targetPcbComponentId =
        baseComponent?.pcb_component_id ?? entry.pcb_component_id

      const remainingEvents = workingEvents.filter((ev) => {
        if (ev.edit_event_id === entry.edit_event_id) return false
        if (
          isSyntheticUndoEditEvent(ev) &&
          ev.edit_event_type === "edit_pcb_component_location" &&
          ev.pcb_component_id === targetPcbComponentId
        ) {
          return false
        }
        return true
      })

      const afterRemaining = applyEditEvents({
        circuitJson: circuitJson as CircuitJson,
        editEvents: remainingEvents,
      })
      const componentAfterRemaining = findPcbComponentForMoveEntry(
        afterRemaining,
        entry,
      )

      if (
        !componentAfterRemaining ||
        approxEqualPoint(componentAfterRemaining.center, entry.original_center)
      ) {
        return {
          didUndo: true,
          nextEditEvents: remainingEvents,
          nextCompletedMoves,
        }
      }

      // The drag was already baked into `circuitJson` (e.g. CLI `manual-edits.json`
      // re-render). Drop any stale baked moves for this component and emit a
      // completed compensating move back to `entry.original_center`.
      const eventsWithoutBakedSameComponent = remainingEvents.filter(
        (ev) =>
          !(
            !ev.in_progress &&
            ev.edit_event_type === "edit_pcb_component_location" &&
            ev.pcb_component_id === componentAfterRemaining.pcb_component_id
          ),
      )

      const baseComponentAfterPrune = findPcbComponentForMoveEntry(
        applyEditEvents({
          circuitJson: circuitJson as CircuitJson,
          editEvents: eventsWithoutBakedSameComponent,
        }),
        entry,
      )
      const revertStartCenter =
        baseComponentAfterPrune?.center ?? componentAfterRemaining.center

      const revertEvent: ManualEditEvent = {
        edit_event_id: `${SYNTHETIC_UNDO_ID_PREFIX}${entry.edit_event_id}_${Date.now()}`,
        edit_event_type: "edit_pcb_component_location",
        pcb_edit_event_type: "edit_component_location",
        pcb_component_id: componentAfterRemaining.pcb_component_id,
        original_center: {
          x: revertStartCenter.x,
          y: revertStartCenter.y,
        },
        new_center: {
          x: entry.original_center.x,
          y: entry.original_center.y,
        },
        in_progress: false,
        created_at: Date.now(),
      }

      return {
        didUndo: true,
        nextEditEvents: [...eventsWithoutBakedSameComponent, revertEvent],
        nextCompletedMoves,
      }
    }
  }

  // Fallback for externally supplied `editEvents` prop without local drag history.
  const fallbackNextEvents = undoLastEditEvent(workingEvents)
  if (fallbackNextEvents !== workingEvents) {
    return {
      didUndo: true,
      nextEditEvents: fallbackNextEvents,
      nextCompletedMoves: [],
    }
  }

  return {
    didUndo: false,
    nextEditEvents: editEvents,
    nextCompletedMoves: [],
  }
}

interface ElementLike {
  tagName?: string
  isContentEditable?: boolean
  getAttribute?: (name: string) => string | null
  closest?: (selector: string) => unknown
  contains?(other: any): boolean
  ownerDocument?: {
    activeElement?: unknown
    body?: unknown
    documentElement?: unknown
  } | null
}

const isDocumentRootElement = (
  element: unknown,
  ownerDocument?: ElementLike["ownerDocument"],
): boolean => {
  if (!element || typeof element !== "object") return true
  if (
    ownerDocument &&
    (element === ownerDocument.body ||
      element === ownerDocument.documentElement)
  ) {
    return true
  }
  const tagName =
    typeof (element as ElementLike).tagName === "string"
      ? ((element as ElementLike).tagName ?? "").toUpperCase()
      : ""
  return tagName === "BODY" || tagName === "HTML"
}

export const isEditableEventTarget = (target: unknown): boolean => {
  if (!target || typeof target !== "object") return false
  const el = target as ElementLike
  const tagName = typeof el.tagName === "string" ? el.tagName.toUpperCase() : ""
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true
  }
  if (el.isContentEditable === true) return true
  const contentEditableAttr = el.getAttribute?.("contenteditable")
  if (contentEditableAttr === "" || contentEditableAttr === "true") {
    return true
  }
  if (
    typeof el.closest === "function" &&
    el.closest('[contenteditable="true"], [contenteditable=""]')
  ) {
    return true
  }
  return false
}

export const shouldFocusViewerOnPointerDown = (target: unknown): boolean => {
  if (isEditableEventTarget(target)) return false
  if (!target || typeof target !== "object") return true
  const el = target as ElementLike
  const tagName = typeof el.tagName === "string" ? el.tagName.toUpperCase() : ""
  if (tagName === "BUTTON" || tagName === "A") return false
  if (
    typeof el.closest === "function" &&
    el.closest("button, a, input, textarea, select")
  ) {
    return false
  }
  return true
}

export interface UndoKeyEventLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  defaultPrevented?: boolean
  target?: unknown
}

export const shouldHandleUndoKeyDown = (
  event: UndoKeyEventLike,
  {
    allowEditing,
    isMovingComponent,
    viewerContainer,
    activeElement,
    isViewerSelected = false,
  }: {
    allowEditing: boolean
    isMovingComponent: boolean
    viewerContainer: ElementLike | null | undefined
    activeElement?: unknown
    isViewerSelected?: boolean
  },
): boolean => {
  if (!allowEditing || isMovingComponent) return false
  if (event.defaultPrevented) return false
  if (!(event.ctrlKey || event.metaKey)) return false
  if (event.shiftKey || event.altKey) return false
  if (typeof event.key !== "string" || event.key.toLowerCase() !== "z") {
    return false
  }
  if (isEditableEventTarget(event.target)) return false
  if (!viewerContainer) return false

  const resolvedActiveElement =
    activeElement !== undefined
      ? activeElement
      : viewerContainer.ownerDocument?.activeElement
  if (isEditableEventTarget(resolvedActiveElement)) return false

  if (resolvedActiveElement === viewerContainer) return true
  if (
    resolvedActiveElement &&
    typeof viewerContainer.contains === "function" &&
    viewerContainer.contains(resolvedActiveElement)
  ) {
    return true
  }

  // `DimensionOverlay` blurs its inner wrapper on `mouseLeave`, resetting
  // `document.activeElement` to `<body>`. Keep undo active if the PCB viewer
  // was the last selected pane and no external element holds focus.
  if (
    isViewerSelected &&
    isDocumentRootElement(resolvedActiveElement, viewerContainer.ownerDocument)
  ) {
    return true
  }

  return false
}

export const dispatchUndoKeyDown = ({
  event,
  allowEditing,
  isMovingComponent,
  viewerContainer,
  activeElement,
  isViewerSelected,
  onUndo,
  onEmptyUndo,
}: {
  event: UndoKeyEventLike & { preventDefault?: () => void }
  allowEditing: boolean
  isMovingComponent: boolean
  viewerContainer: ElementLike | null | undefined
  activeElement?: unknown
  isViewerSelected?: boolean
  onUndo: () => boolean
  onEmptyUndo?: () => void
}): "ignored" | "undid" | "empty" => {
  if (
    !shouldHandleUndoKeyDown(event, {
      allowEditing,
      isMovingComponent,
      viewerContainer,
      activeElement,
      isViewerSelected,
    })
  ) {
    return "ignored"
  }

  event.preventDefault?.()
  if (onUndo()) {
    return "undid"
  }

  onEmptyUndo?.()
  return "empty"
}
