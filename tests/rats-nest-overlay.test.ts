import { describe, expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { computeRatsNestLines } from "../src/components/RatsNestOverlay"

describe("computeRatsNestLines", () => {
  test("connects each port to its nearest distinct point in the same net and preserves isInNet", () => {
    const soup = [
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_0",
        source_port_id: "source_port_0",
        x: 0,
        y: 0,
      },
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_1",
        source_port_id: "source_port_1",
        x: 3,
        y: 4,
      },
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_2",
        source_port_id: "source_port_2",
        x: 20,
        y: 0,
      },
      {
        type: "pcb_smtpad",
        pcb_smtpad_id: "pcb_smtpad_0",
        x: 1,
        y: 0,
      },
      {
        type: "source_trace",
        source_trace_id: "source_trace_0",
        connected_source_port_ids: ["source_port_0", "source_port_1"],
        connected_source_net_ids: ["source_net_gnd"],
      },
      {
        type: "source_trace",
        source_trace_id: "source_trace_1",
        connected_source_port_ids: ["source_port_2"],
        connected_source_net_ids: [],
      },
    ] as unknown as AnyCircuitElement[]

    const netMap = {
      net_0: ["pcb_port_0", "pcb_port_1", "pcb_port_2", "pcb_smtpad_0"],
    }
    const idToNetMap = {
      pcb_port_0: "net_0",
      pcb_port_1: "net_0",
      pcb_port_2: "net_0",
    }

    expect(computeRatsNestLines(soup, netMap, idToNetMap)).toEqual([
      {
        key: "pcb_port_0-0",
        startPoint: { x: 0, y: 0 },
        endPoint: { x: 1, y: 0 },
        isInNet: true,
      },
      {
        key: "pcb_port_1-1",
        startPoint: { x: 3, y: 4 },
        endPoint: { x: 1, y: 0 },
        isInNet: true,
      },
      {
        key: "pcb_port_2-2",
        startPoint: { x: 20, y: 0 },
        endPoint: { x: 3, y: 4 },
        isInNet: false,
      },
    ])
  })

  test("skips ports without a net or without a non-coincident target, and uses first match for duplicate ids", () => {
    const soup = [
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_0",
        source_port_id: "source_port_0",
        x: 5,
        y: 5,
      },
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_1",
        source_port_id: "source_port_1",
        x: 5,
        y: 5,
      },
      {
        type: "pcb_port",
        pcb_port_id: "pcb_port_2",
        source_port_id: "source_port_2",
        x: 0,
        y: 0,
      },
      {
        type: "pcb_via",
        pcb_via_id: "pcb_via_0",
        x: 2,
        y: 0,
      },
      {
        type: "pcb_via",
        pcb_via_id: "pcb_via_0",
        x: 99,
        y: 99,
      },
    ] as unknown as AnyCircuitElement[]

    const netMap = {
      coincident_net: ["pcb_port_0", "pcb_port_1"],
      via_net: ["pcb_port_2", "pcb_via_0"],
    }
    const idToNetMap = {
      pcb_port_0: "coincident_net",
      pcb_port_2: "via_net",
    }

    expect(computeRatsNestLines(soup, netMap, idToNetMap)).toEqual([
      {
        key: "pcb_port_2-2",
        startPoint: { x: 0, y: 0 },
        endPoint: { x: 2, y: 0 },
        isInNet: false,
      },
    ])
  })
})
