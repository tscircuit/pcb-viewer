import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import type { ConnectivityMap } from "circuit-json-to-connectivity-map"
import { getHighlightedCopperPourIds } from "../../src/lib/get-highlighted-copper-pour-ids"
import { createPhaseSkewTraceIndex } from "../../src/lib/phase-skew/create-phase-skew-trace-index"

test("getHighlightedCopperPourIds resolves pour-only source_net_id and pcb_copper_pour_id", () => {
  const elements: AnyCircuitElement[] = [
    {
      type: "source_net",
      source_net_id: "net_ground",
      name: "GND",
      member_source_group_ids: [],
    },
    {
      type: "pcb_copper_pour",
      pcb_copper_pour_id: "pour_top",
      source_net_id: "net_ground",
      layer: "top",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 10,
      height: 10,
      covered_with_solder_mask: false,
    },
    {
      type: "pcb_copper_pour",
      pcb_copper_pour_id: "pour_bottom",
      source_net_id: "net_ground",
      layer: "bottom",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 10,
      height: 10,
      covered_with_solder_mask: false,
    },
    {
      type: "pcb_copper_pour",
      pcb_copper_pour_id: "pour_other",
      source_net_id: "net_vcc",
      layer: "top",
      shape: "rect",
      center: { x: 20, y: 0 },
      width: 5,
      height: 5,
      covered_with_solder_mask: false,
    },
  ]

  const emptyConnectivityMap = {
    getNetConnectedToId: () => undefined,
  } as unknown as ConnectivityMap

  expect(
    getHighlightedCopperPourIds(elements, ["net_ground"], emptyConnectivityMap),
  ).toEqual(["pour_top", "pour_bottom"])

  expect(
    getHighlightedCopperPourIds(elements, ["pour_top"], emptyConnectivityMap),
  ).toEqual(["pour_top", "pour_bottom"])

  expect(
    getHighlightedCopperPourIds(elements, ["unrelated"], emptyConnectivityMap),
  ).toEqual([])
})

test("createPhaseSkewTraceIndex does not expose Object.prototype keys", () => {
  const index = createPhaseSkewTraceIndex([])

  expect(index["toString"]).toBeUndefined()
  expect(index["constructor"]).toBeUndefined()
  expect(index["valueOf"]).toBeUndefined()
})
