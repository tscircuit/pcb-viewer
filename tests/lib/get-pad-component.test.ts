import { expect, test } from "bun:test"
import { cju } from "@tscircuit/circuit-json-util"
import type { AnyCircuitElement } from "circuit-json"
import { getPadComponent } from "../../src/lib/get-pad-component"

test("resolves pad component through pcb_port_id when pad omits pcb_component_id", () => {
  const elements: AnyCircuitElement[] = [
    {
      type: "source_component",
      source_component_id: "sc_u1",
      name: "U1",
      ftype: "simple_chip",
      manufacturer_part_number: "NE555P",
    },
    {
      type: "pcb_component",
      pcb_component_id: "pc_u1",
      source_component_id: "sc_u1",
      center: { x: 0, y: 0 },
      width: 4,
      height: 4,
      rotation: 0,
      layer: "top",
      obstructs_within_bounds: false,
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_1",
      pcb_component_id: "pc_u1",
      source_port_id: "sp_1",
      x: -1,
      y: 0,
      layers: ["top"],
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pad_1",
      pcb_port_id: "pp_1",
      shape: "rect",
      x: -1,
      y: 0,
      width: 0.8,
      height: 0.8,
      layer: "top",
    },
  ]

  const smtPad = cju(elements).pcb_smtpad.get("pad_1") ?? undefined
  expect(getPadComponent(smtPad, elements)).toEqual({
    source_component_id: "sc_u1",
    pcb_component_id: "pc_u1",
    refdes: "U1",
    manufacturer_part_number: "NE555P",
  })
})
