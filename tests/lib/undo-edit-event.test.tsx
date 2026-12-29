import { expect, test } from "bun:test"
import type { ManualEditEvent } from "@tscircuit/props"
import type { AnyCircuitElement, CircuitJson } from "circuit-json"
import { renderToStaticMarkup } from "react-dom/server"
import { PCBViewer } from "../../src/PCBViewer"
import { applyEditEvents } from "../../src/lib/apply-edit-events"
import {
  type CompletedComponentMoveEntry,
  applyUndoToEditState,
  createCompletedComponentMoveEntry,
  dispatchUndoKeyDown,
  isSyntheticUndoEditEvent,
  shouldFocusViewerOnPointerDown,
  shouldHandleUndoKeyDown,
  undoLastEditEvent,
} from "../../src/lib/undo-edit-event"

const makeBaseCircuitJson = (
  r1Center = { x: 0, y: 0 },
  c1Center = { x: 5, y: 2 },
  idSuffix = "",
): AnyCircuitElement[] => [
  {
    type: "pcb_board",
    pcb_board_id: "board_0",
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    num_layers: 2,
    material: "fr4",
  },
  {
    type: "source_component",
    source_component_id: `source_r1${idSuffix}`,
    ftype: "simple_resistor",
    name: "R1",
    resistance: 1000,
  },
  {
    type: "pcb_component",
    pcb_component_id: `pcb_r1${idSuffix}`,
    source_component_id: `source_r1${idSuffix}`,
    center: { ...r1Center },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  },
  {
    type: "pcb_smtpad",
    pcb_smtpad_id: `pad_r1_1${idSuffix}`,
    pcb_component_id: `pcb_r1${idSuffix}`,
    shape: "rect",
    x: r1Center.x - 0.7,
    y: r1Center.y,
    width: 0.6,
    height: 0.8,
    layer: "top",
  },
  {
    type: "source_component",
    source_component_id: `source_c1${idSuffix}`,
    ftype: "simple_capacitor",
    name: "C1",
    capacitance: 1e-6,
  },
  {
    type: "pcb_component",
    pcb_component_id: `pcb_c1${idSuffix}`,
    source_component_id: `source_c1${idSuffix}`,
    center: { ...c1Center },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  },
]

const makeMoveEvent = ({
  id,
  pcbComponentId = "pcb_r1",
  from,
  to,
  inProgress = false,
}: {
  id: string
  pcbComponentId?: string
  from: { x: number; y: number }
  to: { x: number; y: number }
  inProgress?: boolean
}): ManualEditEvent =>
  ({
    edit_event_id: id,
    edit_event_type: "edit_pcb_component_location",
    pcb_edit_event_type: "edit_component_location",
    pcb_component_id: pcbComponentId,
    original_center: { ...from },
    new_center: { ...to },
    in_progress: inProgress,
    created_at: 1,
  }) as ManualEditEvent

test("undoLastEditEvent drops the latest completed move while preserving in-progress drags and skipping zero-delta clicks", () => {
  const drag1 = makeMoveEvent({
    id: "e1",
    from: { x: 0, y: 0 },
    to: { x: 3, y: 4 },
  })
  const clickNoOp = makeMoveEvent({
    id: "e_click",
    from: { x: 3, y: 4 },
    to: { x: 3, y: 4 },
  })
  const activeDrag = makeMoveEvent({
    id: "e_active",
    from: { x: 3, y: 4 },
    to: { x: 6, y: 7 },
    inProgress: true,
  })

  expect(
    undoLastEditEvent([drag1, clickNoOp, activeDrag]).map(
      (e) => e.edit_event_id,
    ),
  ).toEqual(["e_active"])

  const onlyActive = [activeDrag]
  expect(undoLastEditEvent(onlyActive)).toBe(onlyActive)
  expect(undoLastEditEvent([])).toEqual([])
})

test("applyUndoToEditState reverts sequential drags step-by-step on unbaked circuitJson", () => {
  const circuitJson = makeBaseCircuitJson()
  const move1 = makeMoveEvent({
    id: "m1",
    from: { x: 0, y: 0 },
    to: { x: 4, y: 2 },
  })
  const move2 = makeMoveEvent({
    id: "m2",
    from: { x: 4, y: 2 },
    to: { x: 8, y: 6 },
  })

  const completedMoves = [move1, move2]
    .map((event) => createCompletedComponentMoveEntry({ event, circuitJson }))
    .filter((entry): entry is CompletedComponentMoveEntry => entry !== null)

  const undo1 = applyUndoToEditState({
    circuitJson,
    editEvents: [move1, move2],
    completedMoves,
  })
  expect(undo1.didUndo).toBe(true)
  expect(undo1.nextEditEvents.map((e) => e.edit_event_id)).toEqual(["m1"])

  const afterUndo1 = applyEditEvents({
    circuitJson: circuitJson as CircuitJson,
    editEvents: undo1.nextEditEvents,
  })
  expect(
    afterUndo1.find(
      (el) => el.type === "pcb_component" && el.pcb_component_id === "pcb_r1",
    ),
  ).toMatchObject({ center: { x: 4, y: 2 } })
  expect(
    afterUndo1.find(
      (el) => el.type === "pcb_smtpad" && el.pcb_smtpad_id === "pad_r1_1",
    ),
  ).toMatchObject({ x: 3.3, y: 2 })

  const undo2 = applyUndoToEditState({
    circuitJson,
    editEvents: undo1.nextEditEvents,
    completedMoves: undo1.nextCompletedMoves,
  })
  expect(undo2.didUndo).toBe(true)
  expect(undo2.nextEditEvents).toEqual([])

  const afterUndo2 = applyEditEvents({
    circuitJson: circuitJson as CircuitJson,
    editEvents: undo2.nextEditEvents,
  })
  expect(
    afterUndo2.find(
      (el) => el.type === "pcb_component" && el.pcb_component_id === "pcb_r1",
    ),
  ).toMatchObject({ center: { x: 0, y: 0 } })

  const undo3 = applyUndoToEditState({
    circuitJson,
    editEvents: undo2.nextEditEvents,
    completedMoves: undo2.nextCompletedMoves,
  })
  expect(undo3.didUndo).toBe(false)
})

test("applyUndoToEditState reverts CLI/RunFrame drags even after circuitJson re-renders with baked manual edits and empty editEvents", () => {
  const initialCircuitJson = makeBaseCircuitJson({ x: 0, y: 0 })
  const move1 = makeMoveEvent({
    id: "m1",
    from: { x: 0, y: 0 },
    to: { x: 4, y: 5 },
  })
  const move2 = makeMoveEvent({
    id: "m2",
    from: { x: 4, y: 5 },
    to: { x: 9, y: -3 },
  })
  const completedMoves = [move1, move2]
    .map((event) =>
      createCompletedComponentMoveEntry({
        event,
        circuitJson: initialCircuitJson,
      }),
    )
    .filter((entry): entry is CompletedComponentMoveEntry => entry !== null)

  // Simulate CLI re-evaluating circuitJson after persisting `manual-edits.json`
  // (including renumbered pcb_component_id matched via source_component.name "R1")
  const bakedCircuitJson = makeBaseCircuitJson(
    { x: 9, y: -3 },
    { x: 5, y: 2 },
    "_rerendered",
  )

  const undo1 = applyUndoToEditState({
    circuitJson: bakedCircuitJson,
    editEvents: [],
    completedMoves,
  })
  expect(undo1.didUndo).toBe(true)
  expect(undo1.nextEditEvents).toHaveLength(1)
  expect(isSyntheticUndoEditEvent(undo1.nextEditEvents[0]!)).toBe(true)
  expect(undo1.nextEditEvents[0]).toMatchObject({
    edit_event_type: "edit_pcb_component_location",
    pcb_component_id: "pcb_r1_rerendered",
    original_center: { x: 9, y: -3 },
    new_center: { x: 4, y: 5 },
    in_progress: false,
  })

  const renderedAfterUndo1 = applyEditEvents({
    circuitJson: bakedCircuitJson as CircuitJson,
    editEvents: undo1.nextEditEvents,
  })
  expect(
    renderedAfterUndo1.find(
      (el) =>
        el.type === "pcb_component" &&
        el.pcb_component_id === "pcb_r1_rerendered",
    ),
  ).toMatchObject({ center: { x: 4, y: 5 } })

  // Undo second time before CLI finishes re-rendering (still on baked (9, -3))
  const undo2 = applyUndoToEditState({
    circuitJson: bakedCircuitJson,
    editEvents: undo1.nextEditEvents,
    completedMoves: undo1.nextCompletedMoves,
  })
  expect(undo2.didUndo).toBe(true)
  expect(undo2.nextEditEvents).toHaveLength(1)
  expect(undo2.nextEditEvents[0]).toMatchObject({
    pcb_component_id: "pcb_r1_rerendered",
    original_center: { x: 9, y: -3 },
    new_center: { x: 0, y: 0 },
    in_progress: false,
  })

  const renderedAfterUndo2 = applyEditEvents({
    circuitJson: bakedCircuitJson as CircuitJson,
    editEvents: undo2.nextEditEvents,
  })
  expect(
    renderedAfterUndo2.find(
      (el) =>
        el.type === "pcb_component" &&
        el.pcb_component_id === "pcb_r1_rerendered",
    ),
  ).toMatchObject({ center: { x: 0, y: 0 } })

  // Further undo is a no-op (does not undo the synthetic revert event itself)
  const undo3 = applyUndoToEditState({
    circuitJson: bakedCircuitJson,
    editEvents: undo2.nextEditEvents,
    completedMoves: undo2.nextCompletedMoves,
  })
  expect(undo3.didUndo).toBe(false)
})

test("applyUndoToEditState preserves unrelated component moves and skips stale reset history", () => {
  const circuitJson = makeBaseCircuitJson()
  const moveR1 = makeMoveEvent({
    id: "r1_move",
    pcbComponentId: "pcb_r1",
    from: { x: 0, y: 0 },
    to: { x: 2, y: 3 },
  })
  const moveC1 = makeMoveEvent({
    id: "c1_move",
    pcbComponentId: "pcb_c1",
    from: { x: 5, y: 2 },
    to: { x: 7, y: 8 },
  })
  const completedMoves = [moveR1, moveC1]
    .map((event) => createCompletedComponentMoveEntry({ event, circuitJson }))
    .filter((entry): entry is CompletedComponentMoveEntry => entry !== null)

  const undoC1 = applyUndoToEditState({
    circuitJson,
    editEvents: [moveR1, moveC1],
    completedMoves,
  })
  expect(undoC1.didUndo).toBe(true)
  expect(undoC1.nextEditEvents.map((e) => e.edit_event_id)).toEqual(["r1_move"])

  // If the host externally resets everything back to initial circuitJson + [],
  // stale completedMoves entries must be ignored instead of teleporting R1.
  const afterExternalReset = applyUndoToEditState({
    circuitJson,
    editEvents: [],
    completedMoves: undoC1.nextCompletedMoves,
  })
  expect(afterExternalReset.didUndo).toBe(false)
})

test("dispatchUndoKeyDown checks PCB viewer focus, ignores code editor focus and Redo shortcuts, and triggers empty-undo toast callback", () => {
  const childInsideViewer = { tagName: "DIV" }
  const searchInputInsideViewer = { tagName: "INPUT" }
  const externalCodeEditor = { tagName: "DIV", isContentEditable: true }
  const externalPane = { tagName: "DIV" }
  const viewerContainer = {
    tagName: "DIV",
    contains: (node: unknown) =>
      node === viewerContainer ||
      node === childInsideViewer ||
      node === searchInputInsideViewer,
  }

  expect(shouldFocusViewerOnPointerDown(childInsideViewer)).toBe(true)
  expect(shouldFocusViewerOnPointerDown(searchInputInsideViewer)).toBe(false)
  expect(shouldFocusViewerOnPointerDown({ tagName: "BUTTON" })).toBe(false)

  // Ignored when external code editor / external pane has focus
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: externalCodeEditor,
      },
    ),
  ).toBe(false)
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: externalPane,
      },
    ),
  ).toBe(false)

  // Ignored when an input inside the viewer has focus, or Shift+Z (Redo), or active drag
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        target: searchInputInsideViewer,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: searchInputInsideViewer,
      },
    ),
  ).toBe(false)
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: true,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: viewerContainer,
      },
    ),
  ).toBe(false)
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: true,
        viewerContainer,
        activeElement: viewerContainer,
      },
    ),
  ).toBe(false)

  // Fires undo when viewer container (or child) is focused with Ctrl+Z or Cmd+Z
  let undoCalls = 0
  let emptyToastCalls = 0
  let defaultPrevented = false

  const firstResult = dispatchUndoKeyDown({
    event: {
      key: "z",
      ctrlKey: false,
      metaKey: true,
      shiftKey: false,
      altKey: false,
      preventDefault: () => {
        defaultPrevented = true
      },
    },
    allowEditing: true,
    isMovingComponent: false,
    viewerContainer,
    activeElement: childInsideViewer,
    onUndo: () => {
      undoCalls++
      return undoCalls === 1
    },
    onEmptyUndo: () => {
      emptyToastCalls++
    },
  })
  expect(firstResult).toBe("undid")
  expect(defaultPrevented).toBe(true)
  expect(undoCalls).toBe(1)
  expect(emptyToastCalls).toBe(0)

  // Second press when nothing left to undo triggers empty-undo toast notification
  const secondResult = dispatchUndoKeyDown({
    event: {
      key: "Z",
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      altKey: false,
    },
    allowEditing: true,
    isMovingComponent: false,
    viewerContainer,
    activeElement: viewerContainer,
    onUndo: () => {
      undoCalls++
      return false
    },
    onEmptyUndo: () => {
      emptyToastCalls++
    },
  })
  expect(secondResult).toBe("empty")
  expect(undoCalls).toBe(2)
  expect(emptyToastCalls).toBe(1)

  // Remains active when viewer was last selected and DimensionOverlay blurred to <body>,
  // but immediately yields if an external pane/editor owns focus
  const documentBody = { tagName: "BODY" }
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: documentBody,
        isViewerSelected: true,
      },
    ),
  ).toBe(true)
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: documentBody,
        isViewerSelected: false,
      },
    ),
  ).toBe(false)
  expect(
    shouldHandleUndoKeyDown(
      {
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
        altKey: false,
      },
      {
        allowEditing: true,
        isMovingComponent: false,
        viewerContainer,
        activeElement: externalPane,
        isViewerSelected: true,
      },
    ),
  ).toBe(false)
})

test("PCBViewer renders a focusable root container for keyboard undo scoping", () => {
  const html = renderToStaticMarkup(
    <PCBViewer circuitJson={makeBaseCircuitJson()} renderer="canvas" />,
  )
  expect(html).toContain('tabindex="-1"')
  expect(html).toContain("outline:none")
})
