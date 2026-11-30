import { expect, test } from "bun:test"
import type {
  AnyCircuitElement,
  PcbBoard,
  PcbComponent,
  PcbGroup,
  PcbPanel,
  PcbSmtPad,
} from "circuit-json"
import { renderToStaticMarkup } from "react-dom/server"
import { compose, scale, translate } from "transformation-matrix"
import {
  BoardAnchorOffsetOverlay,
  GroupAnchorOffsetOverlay,
  PanelAnchorOffsetOverlay,
} from "../src/components/AnchorOffsetOverlay"
import { ContextProviders } from "../src/components/ContextProviders"
import type { HighlightedPrimitive } from "../src/components/MouseElementTracker"

const TEST_TRANSFORM = compose(translate(500, 500), scale(10, -10))

const makeComponentHoverPrimitive = (
  component: PcbComponent,
): HighlightedPrimitive => {
  const pad: PcbSmtPad = {
    type: "pcb_smtpad",
    pcb_smtpad_id: `pad_${component.pcb_component_id}`,
    pcb_component_id: component.pcb_component_id,
    shape: "rect",
    x: component.center.x,
    y: component.center.y,
    width: 1,
    height: 1,
    layer: "top",
  }
  return {
    _pcb_drawing_object_id: pad.pcb_smtpad_id,
    x: pad.x,
    y: pad.y,
    w: 1,
    h: 1,
    _element: pad,
    _parent_pcb_component: component,
    screen_x: 500 + pad.x * 10,
    screen_y: 500 - pad.y * 10,
    screen_w: 10,
    screen_h: 10,
  }
}

const renderAnchorOverlays = (params: {
  elements: AnyCircuitElement[]
  highlightedPrimitives?: HighlightedPrimitive[]
  showAllOffsets?: boolean
}) =>
  renderToStaticMarkup(
    <ContextProviders
      initialState={{
        is_showing_group_anchor_offsets: params.showAllOffsets ?? true,
      }}
    >
      <PanelAnchorOffsetOverlay
        elements={params.elements}
        highlightedPrimitives={params.highlightedPrimitives ?? []}
        transform={TEST_TRANSFORM}
        containerWidth={1000}
        containerHeight={1000}
      />
      <BoardAnchorOffsetOverlay
        elements={params.elements}
        highlightedPrimitives={params.highlightedPrimitives ?? []}
        transform={TEST_TRANSFORM}
        containerWidth={1000}
        containerHeight={1000}
      />
      <GroupAnchorOffsetOverlay
        elements={params.elements}
        highlightedPrimitives={params.highlightedPrimitives ?? []}
        transform={TEST_TRANSFORM}
        containerWidth={1000}
        containerHeight={1000}
      />
    </ContextProviders>,
  )

const panel: PcbPanel = {
  type: "pcb_panel",
  pcb_panel_id: "panel_1",
  width: 140,
  height: 100,
  center: { x: -15, y: -12 },
  thickness: 1.6,
  covered_with_solder_mask: true,
}

const boardA: PcbBoard = {
  type: "pcb_board",
  pcb_board_id: "board_a",
  pcb_panel_id: "panel_1",
  position_mode: "relative_to_panel_anchor",
  width: 40,
  height: 30,
  thickness: 1.6,
  num_layers: 2,
  material: "fr4",
  center: { x: 20, y: 15 },
  anchor_position: { x: 10, y: 5 },
}

const boardB: PcbBoard = {
  type: "pcb_board",
  pcb_board_id: "board_b",
  pcb_panel_id: "panel_1",
  width: 30,
  height: 20,
  thickness: 1.6,
  num_layers: 2,
  material: "fr4",
  center: { x: -25, y: -18 },
}

const directBoardGroup: PcbGroup = {
  type: "pcb_group",
  pcb_group_id: "group_on_board",
  source_group_id: "src_group_on_board",
  name: "AnalogBlock",
  center: { x: 18, y: 15 },
  anchor_position: { x: 16, y: 13 },
  anchor_alignment: "bottom_left",
  position_mode: "relative_to_group_anchor",
  positioned_relative_to_pcb_board_id: "board_a",
  pcb_component_ids: ["comp_in_board_group"],
}

const childNestedGroup: PcbGroup = {
  type: "pcb_group",
  pcb_group_id: "group_child",
  source_group_id: "src_group_child",
  name: "NestedChild",
  center: { x: 27, y: 25 },
  anchor_position: { x: 27, y: 25 },
  anchor_alignment: "center",
  position_mode: "relative_to_group_anchor",
  positioned_relative_to_pcb_group_id: "group_on_board",
  pcb_component_ids: ["comp_nested"],
}

const directBoardComp: PcbComponent = {
  type: "pcb_component",
  pcb_component_id: "comp_direct_board",
  source_component_id: "src_comp_direct",
  center: { x: 24, y: 19 },
  width: 2,
  height: 2,
  layer: "top",
  rotation: 0,
  obstructs_within_bounds: true,
  position_mode: "relative_to_group_anchor",
  positioned_relative_to_pcb_board_id: "board_a",
}

const nestedComp: PcbComponent = {
  type: "pcb_component",
  pcb_component_id: "comp_nested",
  source_component_id: "src_comp_nested",
  pcb_group_id: "group_child",
  center: { x: 32, y: 32 },
  width: 2,
  height: 2,
  layer: "top",
  rotation: 0,
  obstructs_within_bounds: true,
}

const allElements: AnyCircuitElement[] = [
  panel,
  boardA,
  boardB,
  directBoardGroup,
  childNestedGroup,
  directBoardComp,
  nestedComp,
]

test("group anchor view shows panel-to-board and board-anchor-relative offsets with crosshair anchors", () => {
  const panelMarkup = renderToStaticMarkup(
    <ContextProviders initialState={{ is_showing_group_anchor_offsets: true }}>
      <PanelAnchorOffsetOverlay
        elements={allElements}
        highlightedPrimitives={[]}
        transform={TEST_TRANSFORM}
        containerWidth={1000}
        containerHeight={1000}
      />
    </ContextProviders>,
  )

  // Board A uses its anchor_position (10, 5) relative to panel.center (-15, -12) -> 25.00mm, 17.00mm
  expect(panelMarkup).toContain("25.00mm")
  expect(panelMarkup).toContain("17.00mm")
  expect(panelMarkup).not.toContain("35.00mm")
  // Board B has pcb_panel_id without explicit position_mode and still renders -> -10.00mm, -6.00mm
  expect(panelMarkup).toContain("-10.00mm")
  expect(panelMarkup).toContain("-6.00mm")
  // Boards act as named groups and draw crosshair anchors instead of component circles
  expect(panelMarkup).not.toContain("<circle")

  const boardMarkup = renderToStaticMarkup(
    <ContextProviders initialState={{ is_showing_group_anchor_offsets: true }}>
      <BoardAnchorOffsetOverlay
        elements={allElements}
        highlightedPrimitives={[]}
        transform={TEST_TRANSFORM}
        containerWidth={1000}
        containerHeight={1000}
      />
    </ContextProviders>,
  )

  // Component (24, 19) relative to boardA.anchor_position (10, 5) -> 14.00mm (not 4.00mm from board center)
  expect(boardMarkup).toContain(">14.00mm<")
  expect(boardMarkup).not.toContain(">4.00mm<")
  // Group anchor (16, 13) relative to boardA.anchor_position (10, 5) -> 6.00mm, 8.00mm
  expect(boardMarkup).toContain(">6.00mm<")
  expect(boardMarkup).toContain(">8.00mm<")
})

test("hovering a component inside a nested group highlights both parent board and panel anchor offsets", () => {
  const markup = renderAnchorOverlays({
    elements: allElements,
    highlightedPrimitives: [makeComponentHoverPrimitive(nestedComp)],
    showAllOffsets: false,
  })

  // Nested component -> childGroup -> group_on_board (6.00mm, 8.00mm relative to boardA.anchor_position)
  expect(markup).toContain(">6.00mm<")
  expect(markup).toContain(">8.00mm<")
  // Board A's panel anchor offset (25.00mm, 17.00mm) is shown because hovered component lives on board A
  expect(markup).toContain(">25.00mm<")
  expect(markup).toContain(">17.00mm<")
  // Unrelated direct component on Board A (14.00mm) and unrelated Board B (-10.00mm) stay hidden
  expect(markup).not.toContain(">14.00mm<")
  expect(markup).not.toContain(">-10.00mm<")
})
