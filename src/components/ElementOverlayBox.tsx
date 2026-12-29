import type {
  AnyCircuitElement,
  PcbPlatedHoleOval,
  PcbSmtPadRotatedPill,
} from "circuit-json"
import { filterTracesIfMultiple } from "lib/filter-traces-if-multiple"
import {
  type TraceOverlayElementIndex,
  createTraceOverlayElementIndex,
  getTraceOverlayInfo,
} from "lib/get-trace-overlay-text"
import { createPhaseSkewTraceIndex } from "lib/phase-skew/create-phase-skew-trace-index"
import { getPrimitivePhaseSkewText } from "lib/phase-skew/get-primitive-phase-skew-text"
import { zIndexMap } from "lib/util/z-index-map"
import React, { useEffect, useMemo, useState } from "react"
import { useMeasure } from "react-use"
import { type Matrix, applyToPoint, inverse } from "transformation-matrix"
import { useGlobalStore } from "../global-store"
import type { HighlightedPrimitive } from "./MouseElementTracker"

const containerStyle = {
  position: "absolute",
  inset: 0,
  overflow: "clip",
  pointerEvents: "none",
  color: "red",
  fontFamily: "sans-serif",
  fontSize: 12,
  textShadow: "0 0 2px black",
} as const

export const getTextForHighlightedPrimitive = (
  prim: HighlightedPrimitive,
): string => {
  const {
    _element: element,
    _parent_pcb_component,
    _parent_source_component,
    _source_port,
  } = prim
  switch (element.type) {
    case "pcb_trace": {
      if (element.trace_length) {
        return `${element.trace_length.toFixed(3)}`
      }
      return ""
    }
    case "pcb_smtpad":
    case "pcb_plated_hole": {
      const selectors: string[] = []

      const port_hints = Array.from(
        new Set(
          (element.port_hints ?? []).concat(
            (_source_port as any)?.port_hints ?? [],
          ),
        ),
      )
        .filter((ph) => !/^[0-9]+$/.test(ph))
        .filter((ph) => !ph.includes("unnamed_"))
        // reverse alphabetical order
        .sort((a, b) => b.localeCompare(a))

      const parentName =
        _parent_source_component &&
        "name" in _parent_source_component &&
        _parent_source_component.name &&
        !_parent_source_component.name.includes("unnamed_")
          ? _parent_source_component.name
          : null

      if (port_hints.length > 0) {
        if (parentName) {
          selectors.push(
            ...port_hints.map((ph: string) => `${parentName}.${ph}`),
          )
        } else {
          selectors.push(...port_hints)
        }
      } else if (parentName) {
        selectors.push(parentName)
      }

      return selectors.join(", ")
    }
    default: {
      return ""
    }
  }
}

const layerColorHightlightMap = {
  top: "red",
  bottom: "aqua",
}

type ContainerSize = { width: number; height: number }

function getTooltipOffset({
  cursor,
  size,
  limit,
}: {
  cursor: number
  size: number
  limit: number
}) {
  const gap = 12
  if (cursor + gap + size <= limit) return cursor + gap
  if (cursor - gap >= size) return cursor - gap - size
  // Neither side fits. Allow the label to span the pointer on this axis.
  return Math.max(0, Math.min(cursor + gap, limit - size))
}

function TraceTooltip({
  mousePos,
  containerSize,
  children,
}: {
  mousePos: { x: number; y: number }
  containerSize: ContainerSize
  children: React.ReactNode
}) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  return (
    <div
      ref={ref}
      style={{
        zIndex: zIndexMap.elementOverlay,
        position: "absolute",
        width: "max-content",
        maxWidth: "100%",
        left: getTooltipOffset({
          cursor: mousePos.x,
          size: width,
          limit: containerSize.width,
        }),
        top: getTooltipOffset({
          cursor: mousePos.y,
          size: height,
          limit: containerSize.height,
        }),
        pointerEvents: "none",
      }}
    >
      {children}
    </div>
  )
}

export const HighlightedPrimitiveBoxWithText = ({
  primitive,
  mousePos,
  containerSize,
  traceOverlayElementIndex,
  phaseSkewText,
}: {
  primitive: HighlightedPrimitive
  mousePos: { x: number; y: number }
  containerSize: ContainerSize
  traceOverlayElementIndex: TraceOverlayElementIndex
  phaseSkewText: string | null
}) => {
  const [finalState, setFinalState] = useState(false)
  const primitiveElement = primitive._element

  useEffect(() => {
    setTimeout(() => {
      setFinalState(true)
    }, 100)
  }, [])

  const [x, y, w, h] = [
    primitive.screen_x,
    primitive.screen_y,
    primitive.screen_w,
    primitive.screen_h,
  ]

  const si = primitive.same_space_index ?? 0
  const sip = 26

  const color: string =
    layerColorHightlightMap[
      (primitive as any)?._element
        ?.layer as keyof typeof layerColorHightlightMap
    ] ?? "red"

  // Check for rotation on the parent PCB component
  let rotation = 0
  if (
    primitiveElement.type === "pcb_smtpad" &&
    primitiveElement?.shape === "rotated_rect"
  ) {
    rotation = primitiveElement?.ccw_rotation ?? 0
  } else if (
    primitiveElement.type === "pcb_smtpad" &&
    (primitiveElement?.shape === "pill" ||
      primitiveElement?.shape === "rotated_pill") &&
    "ccw_rotation" in primitive
  ) {
    rotation = (primitiveElement as PcbSmtPadRotatedPill).ccw_rotation ?? 0
  } else if (
    primitiveElement.type === "pcb_plated_hole" &&
    (primitiveElement?.shape === "pill" ||
      primitiveElement?.shape === "oval") &&
    "ccw_rotation" in primitive
  ) {
    rotation = (primitiveElement as PcbPlatedHoleOval).ccw_rotation ?? 0
  }
  // In HighlightedPrimitiveBoxWithText component
  if (primitiveElement.type === "pcb_trace") {
    const traceTextContext = { primitiveElement, traceOverlayElementIndex }
    const overlayInfo = getTraceOverlayInfo(traceTextContext)
    if (!overlayInfo) return null

    return (
      <TraceTooltip mousePos={mousePos} containerSize={containerSize}>
        <div
          style={{
            backgroundColor: "#f2efcc",
            color: overlayInfo.isOverLength ? "red" : "black",
            textShadow: "none",
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
            padding: "4px 6px",
            borderRadius: "4px",
            fontSize: "11px",
            lineHeight: 1.2,
            textAlign: "left",
            whiteSpace: "normal",
            overflowWrap: "anywhere",
          }}
        >
          {overlayInfo.text && <div>{overlayInfo.text}</div>}
          {overlayInfo.name && (
            <div
              style={{
                marginTop: overlayInfo.text ? "2px" : 0,
              }}
            >
              {overlayInfo.name}
            </div>
          )}
          {phaseSkewText && (
            <div data-phase-skew-hover style={{ marginTop: "2px" }}>
              {phaseSkewText}
            </div>
          )}
        </div>
      </TraceTooltip>
    )
  }

  const label = getTextForHighlightedPrimitive(primitive)
  if (label.trim().length === 0) {
    return null
  }

  return (
    <div
      style={{
        zIndex: zIndexMap.elementOverlay,
        position: "absolute",
        left: x - w / 2 - 8,
        top: y - h / 2 - 8,
        width: w + 16,
        height: h + 16,
        color,
        transform: `rotate(${-rotation}deg)`,
        transformOrigin: "center center",
      }}
    >
      <div
        style={{
          // width: finalState ? `${100 + 20 * si}%` : "100%",
          // height: finalState ? `${100 + 20 * si}%` : "100%",
          // marginLeft: finalState ? `${-10 * si}%` : 0,
          // marginTop: finalState ? `${-10 * si}%` : 0,
          width: finalState ? `calc(100% + ${sip * 2 * si}px)` : "100%",
          height: finalState ? `calc(100% + ${sip * 2 * si}px)` : "100%",
          marginLeft: finalState ? `${-sip * si}px` : 0,
          marginTop: finalState ? `${-sip * si}px` : 0,
          border: `1px solid ${color}`,
          opacity: finalState ? 1 : si === 0 ? 1 : 0,
          transition:
            "width 0.2s, height 0.2s, margin-left 0.2s, margin-top 0.2s, opacity 0.2s",
        }}
      >
        <div
          style={{
            position: "absolute",
            bottom: h + 20 + sip * si,
            marginRight: finalState ? `${-sip * si}px` : 0,
            marginBottom: finalState ? 0 : -sip * si,
            transition: "margin-right 0.2s, margin-bottom 0.2s",
            backgroundColor: "#f2efcc",
            color: "black",
            textShadow: "none",
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
            padding: "6px 6px",
            borderRadius: "6px",
            fontSize: "14px",
            transform: `rotate(${rotation}deg)`,
            minWidth: "45px",
            textAlign: "center",
          }}
        >
          {label}
        </div>
      </div>
    </div>
  )
}

export const ElementOverlayBox = ({
  highlightedPrimitives,
  mousePos,
  containerSize,
  elements,
  transform,
}: {
  elements: AnyCircuitElement[]
  highlightedPrimitives: HighlightedPrimitive[]
  mousePos: { x: number; y: number }
  containerSize: ContainerSize
  transform?: Matrix
}) => {
  const [
    is_moving_component,
    is_showing_multiple_traces_length,
    is_showing_differential_pair_phase_skew,
  ] = useGlobalStore((s) => [
    s.is_moving_component,
    s.is_showing_multiple_traces_length,
    s.is_showing_differential_pair_phase_skew,
  ])
  const traceOverlayElementIndex = useMemo(
    () => createTraceOverlayElementIndex(elements),
    [elements],
  )
  const phaseSkewTraceIndex = useMemo(() => {
    if (!is_showing_differential_pair_phase_skew) return undefined
    return createPhaseSkewTraceIndex(elements)
  }, [elements, is_showing_differential_pair_phase_skew])
  const point = transform && applyToPoint(inverse(transform), mousePos)
  const hasSmtPadAndTrace =
    highlightedPrimitives.some((p) => p._element.type === "pcb_smtpad") &&
    highlightedPrimitives.some((p) => p._element.type === "pcb_trace")

  let primitives = highlightedPrimitives
  // If both smtpad and trace are present, only return smtpads
  if (hasSmtPadAndTrace) {
    primitives = primitives.filter((p) => p._element.type === "pcb_smtpad")
  }
  // When having multiple traces filter traces to get only the shortest one
  primitives = filterTracesIfMultiple({
    primitives,
    is_showing_multiple_traces_length,
    traceOverlayElementIndex,
    phaseSkewTraceIndex,
  })

  return (
    <div style={containerStyle}>
      {!is_moving_component &&
        primitives.map((primitive) => (
          <HighlightedPrimitiveBoxWithText
            key={primitive._pcb_drawing_object_id}
            primitive={primitive}
            mousePos={mousePos}
            containerSize={containerSize}
            traceOverlayElementIndex={traceOverlayElementIndex}
            phaseSkewText={getPrimitivePhaseSkewText({
              primitive,
              phaseSkewTraceIndex,
              point,
            })}
          />
        ))}
    </div>
  )
}
