import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { renderToStaticMarkup } from "react-dom/server"
import { compose, scale, translate } from "transformation-matrix"
import { StoreContext } from "../src/components/ContextProviders"
import { EditPlacementOverlay } from "../src/components/EditPlacementOverlay"
import { ToolbarViewMenu } from "../src/components/ToolbarOverlay"
import { createStore } from "../src/global-store"
import { applyEditEvents } from "../src/lib/apply-edit-events"

const sampleCircuitJson: AnyCircuitElement[] = [
  {
    type: "pcb_board",
    pcb_board_id: "board_1",
    center: { x: 0, y: 0 },
    width: 12,
    height: 8,
    thickness: 1.4,
    num_layers: 2,
    material: "fr4",
  },
  {
    type: "pcb_component",
    pcb_component_id: "pcb_component_1",
    source_component_id: "source_component_1",
    center: { x: -2.5, y: 0 },
    width: 2.4,
    height: 1.2,
    layer: "top",
    rotation: 0,
    obstructs_within_bounds: true,
  },
  {
    type: "pcb_smtpad",
    pcb_smtpad_id: "pad_1",
    pcb_component_id: "pcb_component_1",
    shape: "rect",
    x: -3.2,
    y: 0,
    width: 0.8,
    height: 0.9,
    layer: "top",
  },
  {
    type: "pcb_smtpad",
    pcb_smtpad_id: "pad_2",
    pcb_component_id: "pcb_component_1",
    shape: "rect",
    x: -1.8,
    y: 0,
    width: 0.8,
    height: 0.9,
    layer: "top",
  },
]

test("View menu exposes Move Components when allowEditing is enabled and hides it when disabled", () => {
  const defaultStore = createStore()

  const uncheckedHtml = renderToStaticMarkup(
    <StoreContext.Provider value={defaultStore as any}>
      <ToolbarViewMenu />
    </StoreContext.Provider>,
  )
  expect(uncheckedHtml).toContain("Move Components")
  expect(uncheckedHtml).toMatch(
    /<input type="checkbox" readOnly=""\/><span[^>]*>Move Components<\/span>/,
  )

  const moveEnabledStore = createStore({ in_move_footprint_mode: true })
  const checkedHtml = renderToStaticMarkup(
    <StoreContext.Provider value={moveEnabledStore as any}>
      <ToolbarViewMenu />
    </StoreContext.Provider>,
  )
  expect(checkedHtml).toMatch(
    /<input type="checkbox" readOnly="" checked=""\/><span[^>]*>Move Components<\/span>/,
  )

  const disabledEditingHtml = renderToStaticMarkup(
    <StoreContext.Provider value={moveEnabledStore as any}>
      <ToolbarViewMenu allowEditing={false} />
    </StoreContext.Provider>,
  )
  expect(disabledEditingHtml).not.toContain("Move Components")
  expect(disabledEditingHtml).toContain("Show All Trace Lengths")
})

test("EditPlacementOverlay activates component targets in move mode and applyEditEvents relocates footprint pads", () => {
  const transform = compose(translate(200, 150), scale(20, -20))
  const defaultStore = createStore()

  const inactiveOverlayHtml = renderToStaticMarkup(
    <StoreContext.Provider value={defaultStore as any}>
      <EditPlacementOverlay
        soup={sampleCircuitJson}
        transform={transform}
        cancelPanDrag={() => {}}
        onCreateEditEvent={() => {}}
        onModifyEditEvent={() => {}}
      >
        <div data-board-child />
      </EditPlacementOverlay>
    </StoreContext.Provider>,
  )
  expect(inactiveOverlayHtml).not.toContain("translate(-50%, -50%)")

  const moveEnabledStore = createStore({ in_move_footprint_mode: true })
  const activeOverlayHtml = renderToStaticMarkup(
    <StoreContext.Provider value={moveEnabledStore as any}>
      <EditPlacementOverlay
        soup={sampleCircuitJson}
        transform={transform}
        cancelPanDrag={() => {}}
        onCreateEditEvent={() => {}}
        onModifyEditEvent={() => {}}
      >
        <div data-board-child />
      </EditPlacementOverlay>
    </StoreContext.Provider>,
  )
  expect(activeOverlayHtml).toContain("translate(-50%, -50%)")
  expect(activeOverlayHtml).toContain("left:150px;top:150px")

  const editingDisabledHtml = renderToStaticMarkup(
    <StoreContext.Provider value={moveEnabledStore as any}>
      <EditPlacementOverlay
        disabled
        soup={sampleCircuitJson}
        transform={transform}
        cancelPanDrag={() => {}}
        onCreateEditEvent={() => {}}
        onModifyEditEvent={() => {}}
      >
        <div data-board-child />
      </EditPlacementOverlay>
    </StoreContext.Provider>,
  )
  expect(editingDisabledHtml).not.toContain("translate(-50%, -50%)")

  const editedCircuitJson = applyEditEvents({
    circuitJson: sampleCircuitJson,
    editEvents: [
      {
        edit_event_id: "move_1",
        edit_event_type: "edit_pcb_component_location",
        pcb_edit_event_type: "edit_component_location",
        pcb_component_id: "pcb_component_1",
        original_center: { x: -2.5, y: 0 },
        new_center: { x: 2.5, y: 1.2 },
        in_progress: false,
        created_at: 1,
      },
    ],
  })

  const movedComponent = editedCircuitJson.find(
    (el) => el.type === "pcb_component",
  )
  const movedPads = editedCircuitJson.filter((el) => el.type === "pcb_smtpad")
  expect(movedComponent).toMatchObject({
    center: { x: 2.5, y: 1.2 },
  })
  expect(movedPads).toEqual([
    expect.objectContaining({
      pcb_smtpad_id: "pad_1",
      x: expect.closeTo(1.8),
      y: expect.closeTo(1.2),
    }),
    expect.objectContaining({
      pcb_smtpad_id: "pad_2",
      x: expect.closeTo(3.2),
      y: expect.closeTo(1.2),
    }),
  ])
})
