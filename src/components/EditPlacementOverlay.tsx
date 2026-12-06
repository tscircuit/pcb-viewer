import { getPcbElementBounds } from "@tscircuit/circuit-json-util"
import type { AnyCircuitElement, PcbComponent } from "circuit-json"
import { useGlobalStore } from "../global-store"
import { useCallback, useEffect, useRef, useState } from "react"
import type { Matrix } from "transformation-matrix"
import { applyToPoint, identity, inverse } from "transformation-matrix"
import type { ManualEditEvent } from "@tscircuit/props"

interface Props {
  transform?: Matrix
  children: any
  soup: AnyCircuitElement[]
  disabled?: boolean
  cancelPanDrag: () => void
  onPlacementDragActiveChange?: (active: boolean) => void
  onCreateEditEvent: (event: ManualEditEvent) => void
  onModifyEditEvent: (event: Partial<ManualEditEvent>) => void
}

export interface ComponentHitBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

// Tracks native mousedown events claimed by EditPlacementOverlay before they
// bubble up to useMouseMatrixTransform on the ancestor container.
const placementClaimedMouseDownEvents = new WeakSet<Event>()

export const markMouseDownClaimedByPlacement = (event: Event) => {
  placementClaimedMouseDownEvents.add(event)
}

export const isMouseDownClaimedByPlacement = (event: Event) =>
  placementClaimedMouseDownEvents.has(event)

export const getComponentHitBounds = (
  pcb_component: PcbComponent,
  soup: AnyCircuitElement[],
): ComponentHitBounds | null => {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  const includeBounds = (bounds: ComponentHitBounds | null | undefined) => {
    if (!bounds) return
    if (
      !Number.isFinite(bounds.minX) ||
      !Number.isFinite(bounds.maxX) ||
      !Number.isFinite(bounds.minY) ||
      !Number.isFinite(bounds.maxY)
    ) {
      return
    }
    if (bounds.minX < minX) minX = bounds.minX
    if (bounds.maxX > maxX) maxX = bounds.maxX
    if (bounds.minY < minY) minY = bounds.minY
    if (bounds.maxY > maxY) maxY = bounds.maxY
  }

  const center = pcb_component.center
  if (center && Number.isFinite(center.x) && Number.isFinite(center.y)) {
    const halfWidth =
      Number.isFinite(pcb_component.width) && pcb_component.width > 0
        ? pcb_component.width / 2
        : 0
    const halfHeight =
      Number.isFinite(pcb_component.height) && pcb_component.height > 0
        ? pcb_component.height / 2
        : 0
    if (halfWidth > 0 || halfHeight > 0) {
      includeBounds({
        minX: center.x - halfWidth,
        maxX: center.x + halfWidth,
        minY: center.y - halfHeight,
        maxY: center.y + halfHeight,
      })
    }
  }

  for (const el of soup) {
    if (
      !("pcb_component_id" in el) ||
      el.pcb_component_id !== pcb_component.pcb_component_id
    ) {
      continue
    }
    if (
      el.type === "pcb_smtpad" ||
      el.type === "pcb_plated_hole" ||
      el.type === "pcb_hole"
    ) {
      includeBounds(getPcbElementBounds(el))
    }
  }

  if (
    !Number.isFinite(minX) &&
    center &&
    Number.isFinite(center.x) &&
    Number.isFinite(center.y)
  ) {
    return {
      minX: center.x,
      maxX: center.x,
      minY: center.y,
      maxY: center.y,
    }
  }

  if (!Number.isFinite(minX)) return null
  return { minX, maxX, minY, maxY }
}

export const findPcbComponentAtPoint = ({
  soup,
  rwPoint,
  transform,
  paddingPx = 10,
}: {
  soup: AnyCircuitElement[]
  rwPoint: { x: number; y: number }
  transform: Matrix
  paddingPx?: number
}): PcbComponent | null => {
  const scale = Math.abs(transform.a) || 1
  const padding = paddingPx / scale

  for (const el of soup) {
    if (el.type !== "pcb_component") continue
    const bounds = getComponentHitBounds(el, soup)
    if (!bounds) continue
    if (
      rwPoint.x >= bounds.minX - padding &&
      rwPoint.x <= bounds.maxX + padding &&
      rwPoint.y >= bounds.minY - padding &&
      rwPoint.y <= bounds.maxY + padding
    ) {
      return el
    }
  }
  return null
}

export const EditPlacementOverlay = ({
  children,
  disabled: disabledProp,
  transform,
  soup,
  cancelPanDrag,
  onPlacementDragActiveChange,
  onCreateEditEvent,
  onModifyEditEvent,
}: Props) => {
  if (!transform) transform = identity()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activePcbComponentId, setActivePcbComponent] = useState<null | string>(
    null,
  )
  const [dragState, setDragState] = useState<{
    dragStart: { x: number; y: number }
    originalCenter: { x: number; y: number }
    dragEnd: { x: number; y: number }
    edit_event_id: string
  } | null>(null)
  const isPcbComponentActive = activePcbComponentId !== null
  const in_move_footprint_mode = useGlobalStore((s) => s.in_move_footprint_mode)
  const setIsMovingComponent = useGlobalStore((s) => s.setIsMovingComponent)

  const disabled = disabledProp || !in_move_footprint_mode

  const finishDrag = useCallback(() => {
    setActivePcbComponent(null)
    setIsMovingComponent(false)
    onPlacementDragActiveChange?.(false)
    setDragState((current) => {
      if (current) {
        onModifyEditEvent({
          edit_event_id: current.edit_event_id,
          in_progress: false,
        })
      }
      return null
    })
  }, [onModifyEditEvent, onPlacementDragActiveChange, setIsMovingComponent])

  // Claim footprint mousedowns natively before they bubble to the ancestor
  // pan-drag handler in useMouseMatrixTransform.
  useEffect(() => {
    const container = containerRef.current
    if (!container || disabled) return

    const handleNativeMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      const rect = container.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (Number.isNaN(x) || Number.isNaN(y)) return
      const rwMousePoint = applyToPoint(inverse(transform!), { x, y })
      const hit = findPcbComponentAtPoint({
        soup,
        rwPoint: rwMousePoint,
        transform: transform!,
      })
      if (hit) {
        markMouseDownClaimedByPlacement(e)
        onPlacementDragActiveChange?.(true)
        cancelPanDrag()
      }
    }

    container.addEventListener("mousedown", handleNativeMouseDown)
    return () => {
      container.removeEventListener("mousedown", handleNativeMouseDown)
    }
  }, [cancelPanDrag, disabled, onPlacementDragActiveChange, soup, transform])

  useEffect(() => {
    if (!isPcbComponentActive) return
    const handleWindowMouseUp = () => finishDrag()
    window.addEventListener("mouseup", handleWindowMouseUp)
    return () => {
      window.removeEventListener("mouseup", handleWindowMouseUp)
    }
  }, [finishDrag, isPcbComponentActive])

  useEffect(() => {
    if (disabled) {
      onPlacementDragActiveChange?.(false)
    }
    return () => {
      onPlacementDragActiveChange?.(false)
    }
  }, [disabled, onPlacementDragActiveChange])

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        overflow: "hidden",
      }}
      onMouseDown={(e) => {
        if (disabled || e.button !== 0) return
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        if (Number.isNaN(x) || Number.isNaN(y)) return
        const rwMousePoint = applyToPoint(inverse(transform!), { x, y })

        const hitComponent = findPcbComponentAtPoint({
          soup,
          rwPoint: rwMousePoint,
          transform: transform!,
        })

        if (hitComponent) {
          markMouseDownClaimedByPlacement(e.nativeEvent)
          onPlacementDragActiveChange?.(true)
          cancelPanDrag()
          setActivePcbComponent(hitComponent.pcb_component_id)
          const edit_event_id = Math.random().toString()
          setDragState({
            dragStart: rwMousePoint,
            originalCenter: hitComponent.center,
            dragEnd: rwMousePoint,
            edit_event_id,
          })

          onCreateEditEvent({
            edit_event_id,
            edit_event_type: "edit_pcb_component_location",
            pcb_edit_event_type: "edit_component_location",
            pcb_component_id: hitComponent.pcb_component_id,
            original_center: hitComponent.center,
            new_center: hitComponent.center,
            in_progress: true,
            created_at: Date.now(),
          })

          setIsMovingComponent(true)
          e.preventDefault()
          return false
        }

        setActivePcbComponent(null)
        onPlacementDragActiveChange?.(false)
      }}
      onMouseMove={(e) => {
        if (!activePcbComponentId || !dragState) return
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
        if (!activePcbComponentId) return
        finishDrag()
      }}
    >
      {children}
      {!disabled &&
        soup
          .filter((e): e is PcbComponent => e.type === "pcb_component")
          .map((e) => {
            const bounds = getComponentHitBounds(e, soup)
            if (!bounds) return null
            const projectedCenter = applyToPoint(transform, {
              x: (bounds.minX + bounds.maxX) / 2,
              y: (bounds.minY + bounds.maxY) / 2,
            })
            const scale = Math.abs(transform.a) || 1

            return (
              <div
                key={e.pcb_component_id}
                style={{
                  position: "absolute",
                  pointerEvents: "none",
                  // b/c of transform, this is actually center not left/top
                  left: projectedCenter.x,
                  top: projectedCenter.y,
                  width: (bounds.maxX - bounds.minX) * scale + 20,
                  height: (bounds.maxY - bounds.minY) * scale + 20,
                  transform: "translate(-50%, -50%)",
                  background:
                    isPcbComponentActive &&
                    activePcbComponentId === e.pcb_component_id
                      ? "rgba(255, 0, 0, 0.2)"
                      : "",
                }}
              />
            )
          })}
    </div>
  )
}
