import { expect, test } from "bun:test"
import { cju } from "@tscircuit/circuit-json-util"
import type { ManualEditEvent } from "@tscircuit/props"
import type { CircuitJson } from "circuit-json"
import { applyEditEvents } from "../../src/lib/apply-edit-events"

test("handles sequential and already-applied pcb component location edits", () => {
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
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pcb_smtpad_0",
      pcb_component_id: "pcb_component_0",
      shape: "rect",
      x: 1,
      y: 0,
      width: 0.5,
      height: 0.5,
      layer: "top",
    },
  ]

  const makeMoveEvents = (
    steps: Array<[{ x: number; y: number }, { x: number; y: number }]>,
  ): ManualEditEvent[] =>
    steps.map(([originalCenter, newCenter], stepIndex) => ({
      edit_event_id: `edit_event_${stepIndex}`,
      edit_event_type: "edit_pcb_component_location",
      pcb_edit_event_type: "edit_component_location",
      created_at: stepIndex,
      pcb_component_id: "pcb_component_0",
      original_center: originalCenter,
      new_center: newCenter,
    }))

  const chainedEvents = makeMoveEvents([
    [
      { x: 0, y: 0 },
      { x: 4, y: 5 },
    ],
    [
      { x: 4, y: 5 },
      { x: 10, y: 12 },
    ],
  ])

  const movedCircuitJson = applyEditEvents({
    circuitJson,
    editEvents: chainedEvents,
  })
  expect(
    cju(movedCircuitJson).pcb_component.get("pcb_component_0")?.center,
  ).toEqual({ x: 10, y: 12 })
  expect(cju(movedCircuitJson).pcb_smtpad.get("pcb_smtpad_0")).toMatchObject({
    x: 11,
    y: 12,
  })

  const rerenderedCircuitJson = applyEditEvents({
    circuitJson: movedCircuitJson,
    editEvents: chainedEvents,
  })
  expect(
    cju(rerenderedCircuitJson).pcb_component.get("pcb_component_0")?.center,
  ).toEqual({ x: 10, y: 12 })
  expect(
    cju(rerenderedCircuitJson).pcb_smtpad.get("pcb_smtpad_0"),
  ).toMatchObject({
    x: 11,
    y: 12,
  })

  const sharedOriginEvents = makeMoveEvents([
    [
      { x: 0, y: 0 },
      { x: 4, y: 5 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
  ])
  const returnedCircuitJson = applyEditEvents({
    circuitJson,
    editEvents: sharedOriginEvents,
  })
  expect(
    cju(returnedCircuitJson).pcb_component.get("pcb_component_0")?.center,
  ).toEqual({ x: 0, y: 0 })
  expect(cju(returnedCircuitJson).pcb_smtpad.get("pcb_smtpad_0")).toMatchObject(
    {
      x: 1,
      y: 0,
    },
  )
})
