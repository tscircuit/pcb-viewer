import type { AnyCircuitElement, PcbComponent, PcbGroup } from "circuit-json"
import { useGlobalStore } from "../global-store"
import { useRef, useState } from "react"
import type { Matrix } from "transformation-matrix"
import { applyToPoint, identity, inverse } from "transformation-matrix"
import {
  type PcbViewerEditEvent,
  getMovablePcbGroupForComponent,
  getPcbGroupBounds,
} from "../lib/apply-edit-events"

interface Props {
  transform?: Matrix
  children: any
  soup: AnyCircuitElement[]
  disabled?: boolean
  cancelPanDrag: () => void
  onCreateEditEvent: (event: PcbViewerEditEvent) => void
  onModifyEditEvent: (event: Partial<PcbViewerEditEvent>) => void
}

const isInsideOf = (
  pcb_component: PcbComponent,
  point: { x: number; y: number },
  padding = 0,
) => {
  const halfWidth = pcb_component.width / 2
  const halfHeight = pcb_component.height / 2

  const left = pcb_component.center.x - halfWidth - padding
  const right = pcb_component.center.x + halfWidth + padding
  const top = pcb_component.center.y - halfHeight - padding
  const bottom = pcb_component.center.y + halfHeight + padding

  return point.x > left && point.x < right && point.y > top && point.y < bottom
}

export const EditPlacementOverlay = ({
  children,
  disabled: disabledProp,
  transform,
  soup,
  cancelPanDrag,
  onCreateEditEvent,
  onModifyEditEvent,
}: Props) => {
  if (!transform) transform = identity()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activeTarget, setActiveTarget] = useState<
    { kind: "component"; id: string } | { kind: "group"; id: string } | null
  >(null)
  const [dragState, setDragState] = useState<{
    dragStart: { x: number; y: number }
    originalCenter: { x: number; y: number }
    dragEnd: { x: number; y: number }
    edit_event_id: string
  } | null>(null)
  const in_move_footprint_mode = useGlobalStore((s) => s.in_move_footprint_mode)
  const setIsMovingComponent = useGlobalStore((s) => s.setIsMovingComponent)

  const disabled = disabledProp || !in_move_footprint_mode

  const activePcbGroup =
    activeTarget?.kind === "group"
      ? soup.find(
          (e): e is PcbGroup =>
            e.type === "pcb_group" && e.pcb_group_id === activeTarget.id,
        )
      : null

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        overflow: "hidden",
      }}
      onMouseDown={(e) => {
        if (disabled) return
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        if (Number.isNaN(x) || Number.isNaN(y)) return
        const rwMousePoint = applyToPoint(inverse(transform!), { x, y })

        let foundActiveTarget = false
        for (const elm of soup) {
          if (
            elm.type === "pcb_component" &&
            isInsideOf(elm, rwMousePoint, 10 / transform.a)
          ) {
            cancelPanDrag()
            foundActiveTarget = true
            const edit_event_id = Math.random().toString()
            const movableGroup = getMovablePcbGroupForComponent(elm, soup)

            if (movableGroup) {
              const groupBounds = getPcbGroupBounds(movableGroup, soup)
              const originalCenter = movableGroup.center ?? groupBounds.center
              setActiveTarget({ kind: "group", id: movableGroup.pcb_group_id })
              setDragState({
                dragStart: rwMousePoint,
                originalCenter,
                dragEnd: rwMousePoint,
                edit_event_id,
              })

              onCreateEditEvent({
                edit_event_id,
                edit_event_type: "edit_pcb_group_location",
                pcb_group_id: movableGroup.pcb_group_id,
                original_center: originalCenter,
                new_center: originalCenter,
                in_progress: true,
                created_at: Date.now(),
              })
            } else {
              setActiveTarget({ kind: "component", id: elm.pcb_component_id })
              setDragState({
                dragStart: rwMousePoint,
                originalCenter: elm.center,
                dragEnd: rwMousePoint,
                edit_event_id,
              })

              onCreateEditEvent({
                edit_event_id,
                edit_event_type: "edit_pcb_component_location",
                pcb_edit_event_type: "edit_component_location",
                pcb_component_id: elm.pcb_component_id,
                original_center: elm.center,
                new_center: elm.center,
                in_progress: true,
                created_at: Date.now(),
              })
            }

            setIsMovingComponent(true)
            break
          }
        }
        if (!foundActiveTarget) {
          setActiveTarget(null)
        }

        if (foundActiveTarget) {
          e.preventDefault()
          return false
        }
      }}
      onMouseMove={(e) => {
        if (!activeTarget || !dragState) return
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        if (Number.isNaN(x) || Number.isNaN(y)) return
        const rwMousePoint = applyToPoint(inverse(transform!), { x, y })
        setDragState({
          ...dragState,
          dragEnd: rwMousePoint,
        })
        onModifyEditEvent({
          edit_event_id: dragState.edit_event_id,
          new_center: {
            x:
              dragState.originalCenter.x +
              rwMousePoint.x -
              dragState.dragStart.x,
            y:
              dragState.originalCenter.y +
              rwMousePoint.y -
              dragState.dragStart.y,
          },
        })
      }}
      onMouseUp={() => {
        if (!activeTarget) return
        setActiveTarget(null)
        setIsMovingComponent(false)
        if (dragState) {
          onModifyEditEvent({
            edit_event_id: dragState.edit_event_id,
            in_progress: false,
          })
          setDragState(null)
        }
      }}
    >
      {children}
      {!disabled &&
        activePcbGroup &&
        (() => {
          const bounds = getPcbGroupBounds(activePcbGroup, soup)
          const projectedCenter = applyToPoint(transform, bounds.center)
          return (
            <div
              key={activePcbGroup.pcb_group_id}
              style={{
                position: "absolute",
                pointerEvents: "none",
                left: projectedCenter.x,
                top: projectedCenter.y,
                width: bounds.width * Math.abs(transform.a) + 20,
                height: bounds.height * Math.abs(transform.a) + 20,
                transform: "translate(-50%, -50%)",
                background: "rgba(255, 0, 0, 0.2)",
              }}
            />
          )
        })()}
      {!disabled &&
        soup
          .filter((e): e is PcbComponent => e.type === "pcb_component")
          .map((e) => {
            if (!e?.center) return null
            const projectedCenter = applyToPoint(transform, e.center)

            return (
              <div
                key={e.pcb_component_id}
                style={{
                  position: "absolute",
                  pointerEvents: "none",
                  // b/c of transform, this is actually center not left/top
                  left: projectedCenter.x,
                  top: projectedCenter.y,
                  width: e.width * transform.a + 20,
                  height: e.height * transform.a + 20,
                  transform: "translate(-50%, -50%)",
                  background:
                    activeTarget?.kind === "component" &&
                    activeTarget.id === e.pcb_component_id
                      ? "rgba(255, 0, 0, 0.2)"
                      : "",
                }}
              />
            )
          })}
    </div>
  )
}
