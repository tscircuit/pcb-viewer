import { describe, expect, test } from "bun:test"
import type {
  AnyCircuitElement,
  PcbComponent,
  PcbConnectorNotInAccessibleOrientationWarning,
  PcbTraceError,
  SourcePartNotFoundWarning,
} from "circuit-json"
import { renderToStaticMarkup } from "react-dom/server"
import { ToolbarErrorDropdown } from "../src/components/ToolbarErrorDropdown"
import {
  buildErrorPreviewElementIndexes,
  getErrorFocusPoint,
  getErrorPreviewBounds,
  getRelatedIdsForError,
} from "../src/lib/util/error-preview"
import { findErrorElementById, getErrorId } from "../src/lib/util/get-error-id"
import {
  formatToolbarDiagnosticLabel,
  groupErrorsByType,
} from "../src/lib/util/group-errors-by-type"

const noop = () => {}

const usbCPcbComponent: PcbComponent = {
  type: "pcb_component",
  pcb_component_id: "pcb_component_j1",
  source_component_id: "source_component_j1",
  center: { x: 4, y: -6 },
  width: 9,
  height: 7.4,
  layer: "top",
  rotation: 0,
  obstructs_within_bounds: true,
}

const partFetchWarning: SourcePartNotFoundWarning = {
  type: "source_part_not_found_warning",
  warning_type: "source_part_not_found_warning",
  source_part_not_found_warning_id: "source_part_not_found_warning_0",
  source_component_id: "source_component_j1",
  message:
    'Failed to fetch circuit JSON for <connector#0 name=".J1" /> (standard="usb_c"): EasyEDA API rate limit exceeded while searching for "C456012" (HTTP 403).',
}

const orientationWarning: PcbConnectorNotInAccessibleOrientationWarning = {
  type: "pcb_connector_not_in_accessible_orientation_warning",
  warning_type: "pcb_connector_not_in_accessible_orientation_warning",
  pcb_connector_not_in_accessible_orientation_warning_id:
    "pcb_connector_not_in_accessible_orientation_warning_0",
  pcb_component_id: "pcb_component_j1",
  source_component_id: "source_component_j1",
  facing_direction: "x-",
  recommended_facing_direction: "y-",
  message: "Connector faces x-; expected y-",
}

const traceError: PcbTraceError = {
  type: "pcb_trace_error",
  error_type: "pcb_trace_error",
  pcb_trace_error_id: "pcb_trace_error_0",
  message: "Trace clearance violation near J1",
  pcb_trace_id: "pcb_trace_0",
  source_trace_id: "source_trace_0",
  pcb_component_ids: ["pcb_component_j1"],
  pcb_port_ids: [],
}

describe("ToolbarErrorDropdown warning counts, grouping, and focus resolution", () => {
  test("preserves 0 errors / N errors labels and formats warning-only and combined counts", () => {
    expect(
      formatToolbarDiagnosticLabel({ errorCount: 0, warningCount: 0 }),
    ).toBe("0 errors")
    expect(
      formatToolbarDiagnosticLabel({ errorCount: 2, warningCount: 0 }),
    ).toBe("2 errors")
    expect(
      formatToolbarDiagnosticLabel({ errorCount: 0, warningCount: 1 }),
    ).toBe("1 warning")
    expect(
      formatToolbarDiagnosticLabel({ errorCount: 0, warningCount: 2 }),
    ).toBe("2 warnings")
    expect(
      formatToolbarDiagnosticLabel({ errorCount: 1, warningCount: 2 }),
    ).toBe("1 error, 2 warnings")
  })

  test("renders warning counts in amber when no errors exist and opens dropdown with warning groups", () => {
    const cleanHtml = renderToStaticMarkup(
      <ToolbarErrorDropdown
        elements={[usbCPcbComponent]}
        isOpen={true}
        isSmallScreen={false}
        onToggle={noop}
        onClose={noop}
        setHoveredErrorId={noop}
        setFocusedErrorId={noop}
      />,
    )
    expect(cleanHtml).toContain(">0 errors<")

    const warningOnlyHtml = renderToStaticMarkup(
      <ToolbarErrorDropdown
        elements={[usbCPcbComponent, partFetchWarning]}
        isOpen={true}
        isSmallScreen={false}
        onToggle={noop}
        onClose={noop}
        setHoveredErrorId={noop}
        setFocusedErrorId={noop}
      />,
    )
    expect(warningOnlyHtml).toContain(">1 warning<")
    expect(warningOnlyHtml).toContain("rgba(255, 208, 66, 0.902)")
    expect(warningOnlyHtml).toContain("source_part_not_found_warning")
    expect(warningOnlyHtml).toContain("EasyEDA API rate limit exceeded")

    const combinedHtml = renderToStaticMarkup(
      <ToolbarErrorDropdown
        elements={[
          usbCPcbComponent,
          traceError,
          partFetchWarning,
          orientationWarning,
        ]}
        isOpen={true}
        isSmallScreen={false}
        onToggle={noop}
        onClose={noop}
        setHoveredErrorId={noop}
        setFocusedErrorId={noop}
      />,
    )
    expect(combinedHtml).toContain(">1 error, 2 warnings<")
    expect(combinedHtml).toContain("color:red")
    expect(combinedHtml).toContain("pcb_trace_error")
    expect(combinedHtml).toContain("source_part_not_found_warning")
    expect(combinedHtml).toContain(
      "pcb_connector_not_in_accessible_orientation_warning",
    )
  })

  test("groups errors before warnings and resolves source_component_id warning focus bounds", () => {
    const elements: AnyCircuitElement[] = [
      usbCPcbComponent,
      traceError,
      partFetchWarning,
    ]
    const grouped = groupErrorsByType([traceError, partFetchWarning])
    expect(grouped.map((g) => [g.errorType, g.severity])).toEqual([
      ["pcb_trace_error", "error"],
      ["source_part_not_found_warning", "warning"],
    ])

    const warningId = getErrorId(partFetchWarning, 1)
    expect(warningId).toBe("source_part_not_found_warning_0")
    expect(findErrorElementById(elements, warningId)).toBe(partFetchWarning)

    const indexes = buildErrorPreviewElementIndexes(elements)
    expect(getErrorFocusPoint({ error: partFetchWarning, indexes })).toEqual({
      x: 4,
      y: -6,
    })

    const bounds = getErrorPreviewBounds({ error: partFetchWarning, indexes })
    expect(bounds).toEqual({
      minX: -0.5,
      maxX: 8.5,
      minY: -9.7,
      maxY: -2.3,
    })

    expect(getRelatedIdsForError(partFetchWarning, indexes)).toEqual([
      "pcb_component_j1",
    ])
  })
})
