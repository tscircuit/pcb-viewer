import { expect, test } from "bun:test"
import type { CircuitJson, PcbComponent } from "circuit-json"
import {
  applyEditEvents,
  getMovablePcbGroupForComponent,
  getPcbGroupBounds,
} from "../../src/lib/apply-edit-events"

const circuitJson: CircuitJson = [
  {
    type: "pcb_component",
    pcb_component_id: "pcb_component_0",
    source_component_id: "source_component_0",
    center: { x: 0, y: 0 },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  },
]

test("circuit json is reused when there are no edit events", () => {
  expect(applyEditEvents({ circuitJson, editEvents: [] })).toBe(circuitJson)
})

test("circuit json is cloned before applying edit events", () => {
  const editedCircuitJson = applyEditEvents({
    circuitJson,
    editEvents: [
      {
        edit_event_id: "edit_event_0",
        edit_event_type: "edit_pcb_component_location",
        pcb_edit_event_type: "edit_component_location",
        created_at: 0,
        pcb_component_id: "pcb_component_0",
        original_center: { x: 0, y: 0 },
        new_center: { x: 4, y: 5 },
      },
    ],
  })

  expect(editedCircuitJson).not.toBe(circuitJson)
  expect(editedCircuitJson[0]).toMatchObject({ center: { x: 4, y: 5 } })
  expect(circuitJson[0]).toMatchObject({ center: { x: 0, y: 0 } })
})

test("edit_pcb_group_location moves group, nested subgroups, components, and pads together", () => {
  const groupedCircuitJson: CircuitJson = [
    {
      type: "source_group",
      source_group_id: "source_group_board",
      is_subcircuit: true,
    },
    {
      type: "source_group",
      source_group_id: "source_group_outer",
      name: "Outer",
      parent_source_group_id: "source_group_board",
    },
    {
      type: "source_group",
      source_group_id: "source_group_inner",
      name: "Inner",
      parent_source_group_id: "source_group_outer",
    },
    {
      type: "pcb_group",
      pcb_group_id: "pcb_group_outer",
      source_group_id: "source_group_outer",
      name: "Outer",
      center: { x: 10, y: 5 },
      width: 10,
      height: 6,
      anchor_position: { x: 10, y: 5 },
      anchor_alignment: "center",
      pcb_component_ids: ["pcb_comp_1"],
    },
    {
      type: "pcb_group",
      pcb_group_id: "pcb_group_inner",
      source_group_id: "source_group_inner",
      name: "Inner",
      center: { x: 12, y: 6 },
      width: 4,
      height: 2,
      anchor_alignment: "center",
      pcb_component_ids: ["pcb_comp_2"],
    },
    {
      type: "pcb_component",
      pcb_component_id: "pcb_comp_1",
      source_component_id: "source_comp_1",
      pcb_group_id: "pcb_group_outer",
      center: { x: 8, y: 5 },
      width: 2,
      height: 1,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pcb_smtpad_1",
      pcb_component_id: "pcb_comp_1",
      shape: "rect",
      x: 7.5,
      y: 5,
      width: 0.5,
      height: 0.5,
      layer: "top",
    },
    {
      type: "pcb_component",
      pcb_component_id: "pcb_comp_2",
      source_component_id: "source_comp_2",
      pcb_group_id: "pcb_group_inner",
      center: { x: 12, y: 6 },
      width: 2,
      height: 1,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: true,
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pcb_smtpad_2",
      pcb_component_id: "pcb_comp_2",
      shape: "rect",
      x: 12.5,
      y: 6,
      width: 0.5,
      height: 0.5,
      layer: "top",
    },
    {
      type: "pcb_component",
      pcb_component_id: "pcb_comp_outside",
      source_component_id: "source_comp_outside",
      center: { x: -10, y: -10 },
      width: 2,
      height: 1,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: true,
    },
  ]

  const edited = applyEditEvents({
    circuitJson: groupedCircuitJson,
    editEvents: [
      {
        edit_event_id: "edit_group_1",
        edit_event_type: "edit_pcb_group_location",
        pcb_group_id: "pcb_group_outer",
        original_center: { x: 10, y: 5 },
        new_center: { x: 13, y: 9 },
        created_at: 0,
      } as any,
    ],
  })

  expect(
    edited.find(
      (e) => e.type === "pcb_group" && e.pcb_group_id === "pcb_group_outer",
    ),
  ).toMatchObject({
    center: { x: 13, y: 9 },
    anchor_position: { x: 13, y: 9 },
  })
  expect(
    edited.find(
      (e) => e.type === "pcb_group" && e.pcb_group_id === "pcb_group_inner",
    ),
  ).toMatchObject({ center: { x: 15, y: 10 } })
  expect(
    edited.find(
      (e) => e.type === "pcb_component" && e.pcb_component_id === "pcb_comp_1",
    ),
  ).toMatchObject({ center: { x: 11, y: 9 } })
  expect(
    edited.find(
      (e) => e.type === "pcb_smtpad" && e.pcb_smtpad_id === "pcb_smtpad_1",
    ),
  ).toMatchObject({ x: 10.5, y: 9 })
  expect(
    edited.find(
      (e) => e.type === "pcb_component" && e.pcb_component_id === "pcb_comp_2",
    ),
  ).toMatchObject({ center: { x: 15, y: 10 } })
  expect(
    edited.find(
      (e) => e.type === "pcb_smtpad" && e.pcb_smtpad_id === "pcb_smtpad_2",
    ),
  ).toMatchObject({ x: 15.5, y: 10 })
  expect(
    edited.find(
      (e) =>
        e.type === "pcb_component" && e.pcb_component_id === "pcb_comp_outside",
    ),
  ).toMatchObject({ center: { x: -10, y: -10 } })

  // Applying the same event again is idempotent once at new_center
  const editedTwice = applyEditEvents({
    circuitJson: edited,
    editEvents: [
      {
        edit_event_id: "edit_group_1",
        edit_event_type: "edit_pcb_group_location",
        pcb_group_id: "pcb_group_outer",
        original_center: { x: 10, y: 5 },
        new_center: { x: 13, y: 9 },
        created_at: 0,
      } as any,
    ],
  })
  expect(
    editedTwice.find(
      (e) => e.type === "pcb_component" && e.pcb_component_id === "pcb_comp_1",
    ),
  ).toMatchObject({ center: { x: 11, y: 9 } })
})

test("getMovablePcbGroupForComponent selects child groups but skips root groups and board groups", () => {
  const componentInChildGroup: PcbComponent = {
    type: "pcb_component",
    pcb_component_id: "pcb_comp_child",
    source_component_id: "source_comp_child",
    pcb_group_id: "pcb_group_child",
    center: { x: 2, y: 2 },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  }
  const componentInRootGroup: PcbComponent = {
    type: "pcb_component",
    pcb_component_id: "pcb_comp_root",
    source_component_id: "source_comp_root",
    pcb_group_id: "pcb_group_root",
    center: { x: 0, y: 0 },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  }
  const componentInBoardGroup: PcbComponent = {
    type: "pcb_component",
    pcb_component_id: "pcb_comp_board",
    source_component_id: "source_comp_board",
    pcb_group_id: "pcb_group_board",
    center: { x: -4, y: 0 },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  }
  const ungroupedComponent: PcbComponent = {
    type: "pcb_component",
    pcb_component_id: "pcb_comp_free",
    source_component_id: "source_comp_free",
    center: { x: 10, y: 10 },
    width: 2,
    height: 1,
    rotation: 0,
    layer: "top",
    obstructs_within_bounds: true,
  }

  const elements: CircuitJson = [
    {
      type: "source_group",
      source_group_id: "source_group_root",
      is_subcircuit: true,
    },
    {
      type: "source_group",
      source_group_id: "source_group_board",
      parent_source_group_id: "source_group_root",
      is_subcircuit: true,
    },
    {
      type: "source_group",
      source_group_id: "source_group_child",
      parent_source_group_id: "source_group_board",
      name: "G1",
    },
    {
      type: "pcb_board",
      pcb_board_id: "pcb_board_0",
      source_group_id: "source_group_board",
      center: { x: 0, y: 0 },
      width: 30,
      height: 20,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    } as any,
    {
      type: "pcb_group",
      pcb_group_id: "pcb_group_root",
      source_group_id: "source_group_root",
      center: { x: 0, y: 0 },
      width: 30,
      height: 20,
      anchor_alignment: "center",
      pcb_component_ids: ["pcb_comp_root"],
    },
    {
      type: "pcb_group",
      pcb_group_id: "pcb_group_board",
      source_group_id: "source_group_board",
      center: { x: 0, y: 0 },
      width: 30,
      height: 20,
      anchor_alignment: "center",
      pcb_component_ids: ["pcb_comp_board"],
    },
    {
      type: "pcb_group",
      pcb_group_id: "pcb_group_child",
      source_group_id: "source_group_child",
      name: "G1",
      center: { x: 2, y: 2 },
      width: 0,
      height: 0,
      anchor_alignment: "center",
      pcb_component_ids: ["pcb_comp_child"],
    },
    componentInChildGroup,
    componentInRootGroup,
    componentInBoardGroup,
    ungroupedComponent,
  ]

  const movable = getMovablePcbGroupForComponent(
    componentInChildGroup,
    elements,
  )
  expect(movable?.pcb_group_id).toBe("pcb_group_child")
  expect(getPcbGroupBounds(movable!, elements)).toEqual({
    center: { x: 2, y: 2 },
    width: 2,
    height: 1,
  })

  expect(getMovablePcbGroupForComponent(componentInRootGroup, elements)).toBe(
    null,
  )
  expect(getMovablePcbGroupForComponent(componentInBoardGroup, elements)).toBe(
    null,
  )
  expect(getMovablePcbGroupForComponent(ungroupedComponent, elements)).toBe(
    null,
  )
})
