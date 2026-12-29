import type { ManualEditEvent } from "@tscircuit/props"
import type { AnyCircuitElement, SourceTrace } from "circuit-json"
import type { GraphicsObject } from "graphics-debug"
import { applyEditEvents } from "lib/apply-edit-events"
import { calculateBoardSizeKey } from "lib/calculate-board-size-key"
import { calculateCircuitJsonKey } from "lib/calculate-circuit-json-key"
import { getPcbViewportBounds } from "lib/get-pcb-viewport-bounds"
import { ToastContainer, useToast } from "lib/toast"
import {
  type CompletedComponentMoveEntry,
  applyUndoToEditState,
  createCompletedComponentMoveEntry,
  dispatchUndoKeyDown,
  shouldFocusViewerOnPointerDown,
} from "lib/undo-edit-event"
import { zIndexMap } from "lib/util/z-index-map"
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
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
import { type StateProps, useGlobalStore } from "./global-store"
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

const UndoEditHotkeyHandler = ({
  allowEditing,
  viewerContainerRef,
  onUndo,
}: {
  allowEditing: boolean
  viewerContainerRef: RefObject<HTMLDivElement | null>
  onUndo: () => boolean
}) => {
  const isMovingComponent = useGlobalStore((s) => s.is_moving_component)
  const toast = useToast()
  const isViewerSelectedRef = useRef(false)
  const stateRef = useRef({ allowEditing, isMovingComponent, onUndo, toast })
  stateRef.current = { allowEditing, isMovingComponent, onUndo, toast }

  useEffect(() => {
    const updateSelectionFromTarget = (target: EventTarget | null) => {
      const container = viewerContainerRef.current
      if (!container || !target) return
      isViewerSelectedRef.current =
        target === container ||
        (target instanceof Node && container.contains(target))
    }

    const handlePointerDown = (event: MouseEvent) => {
      updateSelectionFromTarget(event.target)
    }
    const handleFocusIn = (event: FocusEvent) => {
      updateSelectionFromTarget(event.target)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const {
        allowEditing: currentAllowEditing,
        isMovingComponent: currentIsMoving,
        onUndo: triggerUndo,
        toast: showToast,
      } = stateRef.current

      dispatchUndoKeyDown({
        event,
        allowEditing: currentAllowEditing,
        isMovingComponent: currentIsMoving,
        viewerContainer: viewerContainerRef.current,
        isViewerSelected: isViewerSelectedRef.current,
        onUndo: triggerUndo,
        onEmptyUndo: () => {
          showToast("No edits to undo", {
            toastId: "pcb-viewer-no-edits-to-undo",
          })
        },
      })
    }

    window.addEventListener("mousedown", handlePointerDown, true)
    window.addEventListener("focusin", handleFocusIn, true)
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      window.removeEventListener("mousedown", handlePointerDown, true)
      window.removeEventListener("focusin", handleFocusIn, true)
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [viewerContainerRef])

  return null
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
  const { transform, setTransform: setTransformOnAnimationFrame } =
    useAnimationFrameTransformState(defaultTransform)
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
    onSetTransform: setTransformOnAnimationFrame,
    enabled: isInteractionEnabled && !isContextMenuOpen,
    shouldDrag: shouldAllowCanvasInteraction,
  })

  const viewerContainerRef = useRef<HTMLDivElement | null>(null)
  const setViewerContainerRef = useCallback(
    (node: HTMLDivElement | null) => {
      viewerContainerRef.current = node
      if (typeof transformRef === "function") {
        ;(transformRef as (el: HTMLDivElement | null) => void)(node)
      } else if (transformRef && "current" in transformRef) {
        ;(transformRef as { current: HTMLDivElement | null }).current = node
      }
    },
    [transformRef],
  )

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

  const initialRenderCompleted = useRef(false)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const circuitJsonKey = useMemo(
    () => calculateCircuitJsonKey(circuitJson),
    [circuitJson],
  )
  const boardSizeKey = useMemo(
    () => calculateBoardSizeKey(circuitJson),
    [circuitJson],
  )

  const resetTransform = () => {
    const elmBounds =
      refDimensions?.width > 0 ? refDimensions : { width: 500, height: 500 }
    const { center, width, height } = getPcbViewportBounds(elements)
    const scaleFactor =
      Math.min(
        (elmBounds.width ?? 0) / width,
        (elmBounds.height ?? 0) / height,
        100,
      ) * 0.75

    const targetTransform = compose(
      translate((elmBounds.width ?? 0) / 2, (elmBounds.height ?? 0) / 2),
      scale(scaleFactor, -scaleFactor, 0, 0),
      translate(-center.x, -center.y),
    )

    setTransform(targetTransform)
    return
  }

  useEffect(() => {
    if (!refDimensions?.width) return
    if (!circuitJson) return
    if (circuitJson.length === 0) return

    if (!initialRenderCompleted.current) {
      resetTransform()
      initialRenderCompleted.current = true
    }
  }, [circuitJson, refDimensions])

  useEffect(() => {
    if (initialRenderCompleted.current === true) {
      resetTransform()
    }
  }, [boardSizeKey])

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
      cancelPanDrag()
      focusComponent(focus, width, height)
    },
    [elements, refDimensions.width, height, cancelPanDrag, focusComponent],
  )

  const completedMovesRef = useRef<CompletedComponentMoveEntry[]>([])
  const latestEditStateRef = useRef({
    pcbElmsPreEdit,
    editEvents,
    onEditEventsChanged,
  })
  latestEditStateRef.current = {
    pcbElmsPreEdit,
    editEvents,
    onEditEventsChanged,
  }

  const onCreateEditEvent = (event: ManualEditEvent) => {
    const completedEntry = createCompletedComponentMoveEntry({
      event,
      circuitJson: pcbElmsPreEdit,
    })
    if (completedEntry) {
      completedMovesRef.current = [...completedMovesRef.current, completedEntry]
    }
    const nextEditEvents = [...editEvents, event]
    setEditEvents(nextEditEvents)
    onEditEventsChanged?.(nextEditEvents)
  }
  const onModifyEditEvent = (modifiedEvent: Partial<ManualEditEvent>) => {
    let newlyCompletedEvent: ManualEditEvent | undefined
    const newEditEvents: ManualEditEvent[] = editEvents.map((e) => {
      if (e.edit_event_id !== modifiedEvent.edit_event_id) return e
      const updated = { ...e, ...modifiedEvent } as ManualEditEvent
      if (e.in_progress && !updated.in_progress) {
        newlyCompletedEvent = updated
      }
      return updated
    })
    if (newlyCompletedEvent) {
      const completedEntry = createCompletedComponentMoveEntry({
        event: newlyCompletedEvent,
        circuitJson: pcbElmsPreEdit,
      })
      if (completedEntry) {
        completedMovesRef.current = [
          ...completedMovesRef.current,
          completedEntry,
        ]
      }
    }
    setEditEvents(newEditEvents)
    onEditEventsChanged?.(newEditEvents)
  }

  const handleUndoEditEvent = useCallback((): boolean => {
    const {
      pcbElmsPreEdit: currentPcbElmsPreEdit,
      editEvents: currentEditEvents,
      onEditEventsChanged: notifyEditEventsChanged,
    } = latestEditStateRef.current

    const { didUndo, nextEditEvents, nextCompletedMoves } =
      applyUndoToEditState({
        circuitJson: currentPcbElmsPreEdit,
        editEvents: currentEditEvents,
        completedMoves: completedMovesRef.current,
      })

    completedMovesRef.current = nextCompletedMoves
    if (!didUndo) {
      if (nextEditEvents !== currentEditEvents) {
        setEditEvents(nextEditEvents)
      }
      return false
    }

    setEditEvents(nextEditEvents)
    notifyEditEventsChanged?.(nextEditEvents)
    return true
  }, [])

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
        ref={setViewerContainerRef}
        tabIndex={-1}
        style={{ position: "relative", outline: "none" }}
        onMouseDownCapture={(event) => {
          if (
            isInteractionEnabled &&
            shouldFocusViewerOnPointerDown(event.target)
          ) {
            viewerContainerRef.current?.focus({ preventScroll: true })
          }
        }}
        onPointerDownCapture={(event) => {
          if (
            isInteractionEnabled &&
            shouldFocusViewerOnPointerDown(event.target)
          ) {
            viewerContainerRef.current?.focus({ preventScroll: true })
          }
          if (!(event.target as Element).closest?.("[data-toolbar-overlay]"))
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
            <UndoEditHotkeyHandler
              allowEditing={allowEditing}
              viewerContainerRef={viewerContainerRef}
              onUndo={handleUndoEditEvent}
            />
            <ToastContainer />
          </ContextProviders>
        </div>
        {clickToInteractEnabled && !isInteractionEnabled && (
          <div
            onClick={() => {
              setIsInteractionEnabled(true)
              resetTransform()
              viewerContainerRef.current?.focus({ preventScroll: true })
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
