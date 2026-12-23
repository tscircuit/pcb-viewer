import { type Matrix, applyToPoint, identity } from "transformation-matrix"
import type { AnyCircuitElement, PcbPort } from "circuit-json"
import { useGlobalStore } from "../global-store"
import { zIndexMap } from "lib/util/z-index-map"
import type { ConnectivityMap } from "circuit-json-to-connectivity-map"
import { useMemo } from "react"

interface Props {
  transform?: Matrix
  soup?: AnyCircuitElement[]
  connectivityMap: ConnectivityMap
  children: any
}

type Point = { x: number; y: number }
export type RatsNestLine = {
  key: string
  startPoint: Point
  endPoint: Point
  isInNet: boolean
}

export function computeRatsNestLines(
  soup: AnyCircuitElement[],
  netMap: Record<string, string[]>,
  idToNetMap: Record<string, string>,
): RatsNestLine[] {
  const pcbPorts: PcbPort[] = []
  const sourcePortsInNet = new Set<string>()
  const positionByTypeAndId = new Map<string, Point>()

  for (const element of soup) {
    if (element.type === "pcb_port") {
      pcbPorts.push(element)
    } else if (
      element.type === "source_trace" &&
      element.connected_source_net_ids.length > 0
    ) {
      for (const sourcePortId of element.connected_source_port_ids) {
        sourcePortsInNet.add(sourcePortId)
      }
    }

    if (
      "x" in element &&
      "y" in element &&
      typeof element.x === "number" &&
      typeof element.y === "number"
    ) {
      const id = (element as Record<string, unknown>)[`${element.type}_id`]
      if (typeof id === "string") {
        const key = `${element.type}:${id}`
        if (!positionByTypeAndId.has(key)) {
          positionByTypeAndId.set(key, { x: element.x, y: element.y })
        }
      }
    }
  }

  const netPointsByNetId = new Map<string, Point[]>()
  const getNetPoints = (netId: string): Point[] => {
    let points = netPointsByNetId.get(netId)
    if (points) return points
    points = []
    const connectedIds = netMap[netId] || []
    for (const id of connectedIds) {
      const type = id.replace(/_\d+$/, "")
      const pos = positionByTypeAndId.get(`${type}:${id}`)
      if (pos) points.push(pos)
    }
    netPointsByNetId.set(netId, points)
    return points
  }

  const lines: RatsNestLine[] = []
  for (let index = 0; index < pcbPorts.length; index++) {
    const port = pcbPorts[index]
    const netId = idToNetMap[port.pcb_port_id]
    if (!netId) continue

    const startPoint = { x: port.x, y: port.y }
    const netPoints = getNetPoints(netId)
    let nearestPoint: Point | null = null
    let minDistSq = Infinity

    for (const pos of netPoints) {
      const dx = startPoint.x - pos.x
      const dy = startPoint.y - pos.y
      const distSq = dx * dx + dy * dy
      if (distSq < minDistSq && distSq > 0) {
        minDistSq = distSq
        nearestPoint = pos
      }
    }

    if (!nearestPoint) continue

    lines.push({
      key: `${port.pcb_port_id}-${index}`,
      startPoint,
      endPoint: nearestPoint,
      isInNet: sourcePortsInNet.has(port.source_port_id),
    })
  }

  return lines
}

export const RatsNestOverlay = ({
  transform,
  soup,
  connectivityMap,
  children,
}: Props) => {
  const isShowingRatsNest = useGlobalStore((s) => s.is_showing_rats_nest)
  const { netMap, idToNetMap } = connectivityMap

  const ratsNestLines = useMemo(() => {
    if (!soup || !isShowingRatsNest) return []
    return computeRatsNestLines(soup, netMap, idToNetMap)
  }, [soup, netMap, idToNetMap, isShowingRatsNest])

  if (!soup || !isShowingRatsNest) return children
  if (!transform) transform = identity()

  return (
    <div style={{ position: "relative" }}>
      {children}
      <svg
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          opacity: 0.5,
          zIndex: zIndexMap.ratsNestOverlay,
        }}
      >
        {ratsNestLines.map(({ key, startPoint, endPoint, isInNet }) => {
          const transformedStart = applyToPoint(transform, startPoint)
          const transformedEnd = applyToPoint(transform, endPoint)

          return (
            <line
              key={key}
              x1={transformedStart.x}
              y1={transformedStart.y}
              x2={transformedEnd.x}
              y2={transformedEnd.y}
              stroke="white"
              strokeWidth="1"
              strokeDasharray={isInNet ? "6,6" : undefined}
            />
          )
        })}
      </svg>
    </div>
  )
}
