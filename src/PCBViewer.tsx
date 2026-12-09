import { getPcbViewportBounds } from "lib/get-pcb-viewport-bounds"
import type { ManualEditEvent } from "@tscircuit/props"
import type { AnyCircuitElement, SourceTrace } from "circuit-json"
import type { GraphicsObject } from "graphics-debug"
import { applyEditEvents } from "lib/apply-edit-events"
import { calculateBoardSizeKey } from "lib/calculate-board-size-key"
import { calculateCircuitJsonKey } from "lib/calculate-circuit-json-key"
import { ToastContainer } from "lib/toast"
import { zIndexMap } from "lib/util/z-index-map"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMeasure } from "react-use"
import { type Matrix, compose, scale, translate } from "transformation-matrix"
import useMouseMatrixTransform from "use-mouse-matrix-transform"
import { CanvasElementsRenderer } from "./components/CanvasElementsRenderer"
import { ContextProviders } from "./components/ContextProviders"
import type { BoundsSelection } from "./components/DimensionOverlay"
import {
  type RenderingEngine,
  RenderingEngineContext,
} from "./components/RenderingEngineContext"
import type { StateProps } from "./global-store"
import { useAnimationFrameTransformState } from "./hooks/useAnimationFrameTransformState"
import {
  STORAGE_KEYS,
  getStoredString,
  setStoredString,
} from "./hooks/useLocalStorage"
import { usePcbComponentSearchFocus } from "./hooks/usePcbComponentSearchFocus"
import type { PcbViewerController } from "./hooks/usePcbViewerController"
import type { ViewSchematicComponentEvent } from "./lib/get-pad-component"
import { getPcbComponentFocus } from "./lib/get-pcb-component-focus"

const defaultTransform = compose(translate(400, 300), scale(40, -40))

const getPreferredRenderer = (): RenderingEngine => {
  const stored = getStoredString(STORAGE_KEYS.RENDERING_ENGINE, "webgpu")
  return stored === "canvas" || stored === "webgpu" ? stored : "webgpu"
}

type Props = {
  circuitJson?: AnyCircuitElement[]
  height?: number
  /** Initial engine override; otherwise restores the saved user preference.
   * Users can switch via the context menu. Prop changes reset it.
   * WebGPU runs in a worker and reports failures without changing engines. */
  renderer?: "webgpu" | "canvas"
  allowEditing?: boolean
  editEvents?: ManualEditEvent[]
  initialState?: Partial<StateProps>
  onEditEventsChanged?: (editEvents: ManualEditEvent[]) => void
  /** Called once after the active renderer first paints the current Circuit JSON. */
  onRenderComplete?: () => void
  /** Omit when the host has no enabled schematic tab. */
  onViewSchematicComponent?: (event: ViewSchematicComponentEvent) => void
  onBoundsSelected?: (bounds: BoundsSelection) => void
  focusOnHover?: boolean
  clickToInteractEnabled?: boolean
  debugGraphics?: GraphicsObject | null
  disablePcbGroups?: boolean
  /** Connect the controller returned by usePcbViewerController. */
  controller?: PcbViewerController
}

export const PCBViewer = ({
  circuitJson,
  debugGraphics,
  height = 600,
  renderer,
  initialState,
  allowEditing = true,
  editEvents: editEventsProp,
  onEditEventsChanged,
  onRenderComplete,
  onBoundsSelected,
  onViewSchematicComponent,
  focusOnHover = false,
  clickToInteractEnabled = false,
  disablePcbGroups = false,
  controller,
}: Props) => {
  const [activeRenderer, setActiveRenderer] = useState<RenderingEngine>(
    () => renderer ?? getPreferredRenderer(),
  )
  const [focusedPcbComponent, setFocusedPcbComponent] =
    useState<PcbViewerController["focusRequest"]>(null)
  useEffect(
    () => setActiveRenderer(renderer ?? getPreferredRenderer()),
    [renderer],
  )
  const setPreferredRenderer = useCallback((engine: RenderingEngine) => {
    setActiveRenderer(engine)
    setStoredString(STORAGE_KEYS.RENDERING_ENGINE, engine)
  }, [])
  const renderingEngine = useMemo(
    () => ({ renderer: activeRenderer, setRenderer: setPreferredRenderer }),
    [activeRenderer, setPreferredRenderer],
  )
  const [isInteractionEnabled, setIsInteractionEnabled] = useState(
    !clickToInteractEnabled,
  )
  const [isContextMenuOpen, setIsContextMenuOpen] = useState(false)
  const contextMenuOpenRef = useRef(false)
  const [ref, refDimensions] = useMeasure()
  const viewportWidth = refDimensions.width
  const automaticFitTransform = useRef<Matrix | null>(null)
  const lastFit = useRef<{
    boardSizeKey: string
    width: number
    height: number
  } | null>(null)
  const { transform, setTransform: setTransformOnAnimationFrame } =
    useAnimationFrameTransformState(defaultTransform)
  const onMouseTransformChange = useCallback(
    (next: Matrix) => {
      const fit = automaticFitTransform.current
      // Mouse and touch can report an unchanged transform on a simple click.
      if (
        fit &&
        (fit.a !== next.a ||
          fit.b !== next.b ||
          fit.c !== next.c ||
          fit.d !== next.d ||
          fit.e !== next.e ||
          fit.f !== next.f)
      ) {
        automaticFitTransform.current = null
      }
      setTransformOnAnimationFrame(next)
    },
    [setTransformOnAnimationFrame],
  )
  const shouldAllowCanvasInteraction = useCallback(
    (event: MouseEvent | TouchEvent | WheelEvent) => {
      if (contextMenuOpenRef.current) return false
      if (
        event instanceof MouseEvent &&
        (event.button === 2 || (event.buttons & 2) !== 0)
      )
        return false
      const target = event.target
      if (!(target instanceof Element)) return true

      return !target.closest("[data-toolbar-overlay]")
    },
    [],
  )

  const {
    ref: transformRef,
    setTransform: setMouseTransform,
    cancelDrag: cancelPanDrag,
  } = useMouseMatrixTransform({
    initialTransform: defaultTransform,
    onSetTransform: onMouseTransformChange,
    enabled: isInteractionEnabled && !isContextMenuOpen,
    shouldDrag: shouldAllowCanvasInteraction,
  })

  const { focusComponent, cancelSearchAnimation } = usePcbComponentSearchFocus({
    transform,
    setTransform: setMouseTransform,
    focusedPcbComponent,
    setFocusedPcbComponent,
    circuitJson,
  })

  const setTransform = useCallback(
    (next: Matrix) => {
      cancelSearchAnimation()
      setMouseTransform(next)
    },
    [cancelSearchAnimation, setMouseTransform],
  )

  const onContextMenuOpenChange = useCallback(
    (open: boolean) => {
      contextMenuOpenRef.current = open
      if (open) cancelPanDrag()
      setIsContextMenuOpen(open)
    },
    [cancelPanDrag],
  )

  let [editEvents, setEditEvents] = useState<ManualEditEvent[]>([])
  editEvents = editEventsProp ?? editEvents

  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const circuitJsonKey = useMemo(
    () => calculateCircuitJsonKey(circuitJson),
    [circuitJson],
  )
  const boardSizeKey = useMemo(
    () => calculateBoardSizeKey(circuitJson),
    [circuitJson],
  )
  const hasCircuit = Boolean(circuitJson?.length)

  const pcbElmsPreEdit = useMemo(() => {
    return (
      circuitJson?.filter(
        (e: any) => e.type.startsWith("pcb_") || e.type.startsWith("source_"),
      ) ?? []
    )
  }, [circuitJson, circuitJsonKey])

  const elements = useMemo(() => {
    return applyEditEvents({
      circuitJson: pcbElmsPreEdit as any,
      editEvents,
    })
  }, [pcbElmsPreEdit, editEvents])

  const resetTransform = useCallback(() => {
    const measured = viewportWidth > 0 && height > 0
    const fitWidth = measured ? viewportWidth : 500
    const fitHeight = measured ? height : 500
    const bounds = getPcbViewportBounds(elements)
    const scaleFactor =
      Math.min(fitWidth / bounds.width, fitHeight / bounds.height, 100) * 0.75
    const targetTransform = compose(
      translate(fitWidth / 2, fitHeight / 2),
      scale(scaleFactor, -scaleFactor),
      translate(-bounds.center.x, -bounds.center.y),
    )

    automaticFitTransform.current = targetTransform
    if (measured && hasCircuit) {
      lastFit.current = { boardSizeKey, width: viewportWidth, height }
    }
    setTransform(targetTransform)
  }, [boardSizeKey, elements, hasCircuit, height, setTransform, viewportWidth])

  useEffect(() => {
    if (!hasCircuit) {
      lastFit.current = null
      return
    }
    if (viewportWidth <= 0 || height <= 0) return

    const previous = lastFit.current
    if (previous?.boardSizeKey === boardSizeKey) {
      const resized =
        previous.width !== viewportWidth || previous.height !== height
      if (!resized || !automaticFitTransform.current) return
    }

    resetTransform()
  }, [boardSizeKey, hasCircuit, height, resetTransform, viewportWidth])

  useEffect(() => {
    const request = controller?.focusRequest
    if (!request || !refDimensions.width || !height || !elements.length) return
    const focus = getPcbComponentFocus(
      elements,
      request.pcbComponentId,
      refDimensions.width,
      height,
    )
    if (focus) {
      automaticFitTransform.current = null
      cancelPanDrag()
      setTransform(focus.transform)
      setFocusedPcbComponent(request)
    }
    controller.onFocusRequestHandled(request)
  }, [
    controller,
    elements,
    refDimensions.width,
    height,
    cancelPanDrag,
    setTransform,
  ])

  const focusSearchComponent = useCallback(
    (pcbComponentId: string) => {
      const width = refDimensions.width
      const focus = getPcbComponentFocus(
        elements,
        pcbComponentId,
        width,
        height,
      )
      if (!focus) return
      automaticFitTransform.current = null
      cancelPanDrag()
      focusComponent(focus, width, height)
    },
    [elements, refDimensions.width, height, cancelPanDrag, focusComponent],
  )

  const onCreateEditEvent = (event: ManualEditEvent) => {
    setEditEvents([...editEvents, event])
    onEditEventsChanged?.([...editEvents, event])
  }
  const onModifyEditEvent = (modifiedEvent: Partial<ManualEditEvent>) => {
    const newEditEvents: ManualEditEvent[] = editEvents.map((e) =>
      e.edit_event_id === modifiedEvent.edit_event_id
        ? ({ ...e, ...modifiedEvent } as ManualEditEvent)
        : e,
    )
    setEditEvents(newEditEvents)
    onEditEventsChanged?.(newEditEvents)
  }

  const mergedInitialState = useMemo(
    () => ({
      ...initialState,
      ...(disablePcbGroups && { is_showing_pcb_groups: false }),
    }),
    [initialState, disablePcbGroups],
  )

  return (
    <RenderingEngineContext.Provider value={renderingEngine}>
      <div
        ref={transformRef as any}
        style={{ position: "relative" }}
        onPointerDownCapture={(event) => {
          if (!(event.target as Element).closest("[data-toolbar-overlay]"))
            cancelSearchAnimation()
        }}
        onWheelCapture={(event) => {
          if (!(event.target as Element).closest("[data-toolbar-overlay]"))
            cancelSearchAnimation()
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div ref={ref as any}>
          <ContextProviders
            initialState={mergedInitialState}
            disablePcbGroups={disablePcbGroups}
          >
            <CanvasElementsRenderer
              renderer={activeRenderer}
              transform={transform}
              setTransform={setTransform}
              height={height}
              width={refDimensions.width}
              allowEditing={allowEditing}
              focusOnHover={focusOnHover}
              onBoundsSelected={onBoundsSelected}
              onViewSchematicComponent={onViewSchematicComponent}
              focusedPcbComponent={focusedPcbComponent}
              onSearchComponent={focusSearchComponent}
              cancelPanDrag={cancelPanDrag}
              onContextMenuOpenChange={onContextMenuOpenChange}
              onCreateEditEvent={onCreateEditEvent}
              onModifyEditEvent={onModifyEditEvent}
              onRenderComplete={onRenderComplete}
              grid={{
                spacing: 1,
                view_window: {
                  left: 0,
                  right: refDimensions.width || 500,
                  top: height,
                  bottom: 0,
                },
              }}
              elements={elements as SourceTrace[]}
              debugGraphics={debugGraphics}
            />
            <ToastContainer />
          </ContextProviders>
        </div>
        {clickToInteractEnabled && !isInteractionEnabled && (
          <div
            onClick={() => {
              setIsInteractionEnabled(true)
              resetTransform()
            }}
            onTouchStart={(e) => {
              const touch = e.touches[0]
              touchStartRef.current = {
                x: touch.clientX,
                y: touch.clientY,
              }
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches[0]
              const start = touchStartRef.current
              if (!start) return

              const deltaX = Math.abs(touch.clientX - start.x)
              const deltaY = Math.abs(touch.clientY - start.y)

              if (deltaX < 10 && deltaY < 10) {
                e.preventDefault()
                setIsInteractionEnabled(true)
                resetTransform()
              }

              touchStartRef.current = null
            }}
            style={{
              position: "absolute",
              inset: 0,
              cursor: "pointer",
              zIndex: zIndexMap.clickToInteractOverlay,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              touchAction: "pan-x pan-y pinch-zoom",
            }}
          >
            <div
              style={{
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                color: "white",
                padding: "12px 24px",
                borderRadius: "8px",
                fontSize: "16px",
                pointerEvents: "none",
              }}
            >
              {typeof window !== "undefined" &&
              ("ontouchstart" in window || navigator.maxTouchPoints > 0)
                ? "Touch to Interact"
                : "Click to Interact"}
            </div>
          </div>
        )}
      </div>
    </RenderingEngineContext.Provider>
  )
}
