import type { AnyCircuitElement, LayerRef } from "circuit-json"
import colors from "lib/colors"
import { getErrorId, getOrderedToolbarDiagnostics } from "lib/util/get-error-id"
import {
  type HighlightablePcbWarning,
  findPcbWarningComponent,
  getPcbWarningHighlightLabel,
  isHighlightablePcbWarning,
} from "lib/util/get-pcb-warning-highlight"
import { zIndexMap } from "lib/util/z-index-map"
import { useEffect, useMemo, useRef } from "react"
import { useMeasure } from "react-use"
import { type Matrix, applyToPoint, identity } from "transformation-matrix"
import { useGlobalStore } from "../global-store"

interface BaseCircuitElement {
  type: string
}

interface PcbComponent extends BaseCircuitElement {
  type: "pcb_component"
  pcb_component_id: string
  width: number
  height: number
  source_component_id: string
  center: { x: number; y: number }
  rotation: number
  layer: LayerRef
  obstructs_within_bounds: boolean
}

type PcbComponentId = PcbComponent["pcb_component_id"]

interface Props {
  transform?: Matrix
  elements?: AnyCircuitElement[]
  children: any
}

export const WarningGraphicsOverlay = ({
  children,
  transform = identity(),
  elements = [],
}: Props) => {
  const [containerRef, { width, height }] = useMeasure<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { isShowingDrcWarnings, hoveredErrorId, focusedErrorId } =
    useGlobalStore((state) => ({
      isShowingDrcWarnings: state.is_showing_drc_warnings,
      hoveredErrorId: state.hovered_error_id,
      focusedErrorId: state.focused_error_id,
    }))
  const activeErrorId = focusedErrorId ?? hoveredErrorId

  const { pcbComponentById, pcbComponentBySourceId, warnings, warningIdByRef } =
    useMemo(() => {
      const pcbComponentById = new Map<PcbComponentId, PcbComponent>()
      const pcbComponentBySourceId = new Map<string, PcbComponent>()
      const warnings: HighlightablePcbWarning[] = []
      const warningIdByRef = new Map<HighlightablePcbWarning, string>()

      for (const element of elements) {
        if (element.type === "pcb_component") {
          pcbComponentById.set(element.pcb_component_id, element)
          if (element.source_component_id) {
            pcbComponentBySourceId.set(element.source_component_id, element)
          }
        } else if (isHighlightablePcbWarning(element)) {
          warnings.push(element)
        }
      }

      const { diagnosticElements } = getOrderedToolbarDiagnostics(elements)
      diagnosticElements.forEach((diagnostic, index) => {
        if (isHighlightablePcbWarning(diagnostic)) {
          warningIdByRef.set(diagnostic, getErrorId(diagnostic, index))
        }
      })

      return {
        pcbComponentById,
        pcbComponentBySourceId,
        warnings,
        warningIdByRef,
      }
    }, [elements])

  const hasActiveHighlightedWarning = useMemo(
    () =>
      Boolean(
        activeErrorId &&
          warnings.some(
            (warning) => warningIdByRef.get(warning) === activeErrorId,
          ),
      ),
    [activeErrorId, warningIdByRef, warnings],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !width || !height) return

    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    ctx.clearRect(0, 0, width, height)

    ctx.strokeStyle = colors.board.drc_warning
    const labelCountByComponentId = new Map<string, number>()

    warnings.forEach((warning) => {
      const isHighlighted =
        Boolean(activeErrorId) && warningIdByRef.get(warning) === activeErrorId
      if (!isShowingDrcWarnings && !isHighlighted) return

      const component = findPcbWarningComponent(warning, {
        pcbComponentById,
        pcbComponentBySourceId,
      })

      if (!component) return

      const { width, height, center } = component

      const transformedCenter = applyToPoint(transform, center)

      const scaledWidth = width * Math.abs(transform.a)
      const scaledHeight = height * Math.abs(transform.d)

      const boxPadding = 0.1 * Math.abs(transform.a)

      const boxWidth = scaledWidth + boxPadding * 2
      const boxHeight = scaledHeight + boxPadding * 2
      const x = transformedCenter.x - boxWidth / 2
      const y = transformedCenter.y - boxHeight / 2

      ctx.lineWidth = isHighlighted ? 3 : 2
      ctx.beginPath()
      ctx.rect(x, y, boxWidth, boxHeight)
      ctx.stroke()

      const labelText = getPcbWarningHighlightLabel(warning)
      const labelPadding = 4
      const fontSize = Math.max(8, Math.min(12, 10 * Math.abs(transform.a)))
      ctx.font = `${fontSize}px sans-serif`
      const labelMetrics = ctx.measureText(labelText)
      const labelWidth = labelMetrics.width + labelPadding * 2
      const labelHeight = fontSize + labelPadding * 2
      const componentLabelIndex =
        labelCountByComponentId.get(component.pcb_component_id) ?? 0
      labelCountByComponentId.set(
        component.pcb_component_id,
        componentLabelIndex + 1,
      )
      const labelX = x + (boxWidth - labelWidth) / 2
      const labelY = y + boxHeight + 5 + componentLabelIndex * (labelHeight + 4)

      ctx.fillStyle = "rgba(0, 0, 0, 0.7)"
      ctx.beginPath()
      ctx.roundRect(labelX, labelY, labelWidth, labelHeight, 3)
      ctx.fill()

      ctx.fillStyle = colors.board.drc_warning
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(labelText, labelX + labelWidth / 2, labelY + labelHeight / 2)
    })
  }, [
    activeErrorId,
    height,
    isShowingDrcWarnings,
    pcbComponentById,
    pcbComponentBySourceId,
    transform,
    warningIdByRef,
    warnings,
    width,
  ])

  if (!isShowingDrcWarnings && !hasActiveHighlightedWarning) {
    return (
      <div
        ref={containerRef}
        style={{ position: "relative", width: "100%", height: "100%" }}
      >
        {children}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "100%", height: "100%" }}
    >
      {children}
      <canvas
        ref={canvasRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          pointerEvents: "none",
          zIndex: zIndexMap.warnings,
        }}
      />
    </div>
  )
}
