import type { AnyCircuitElement } from "circuit-json"

export const isToolbarErrorElement = (
  element: { type?: string; error_type?: unknown } | null | undefined,
): element is AnyCircuitElement & { error_type?: string; message?: string } =>
  Boolean(
    element &&
      ((typeof element.error_type === "string" &&
        element.error_type.length > 0) ||
        element.type?.includes("error")),
  )

export const isToolbarWarningElement = (
  element:
    | { type?: string; error_type?: unknown; warning_type?: unknown }
    | null
    | undefined,
): element is AnyCircuitElement & {
  warning_type?: string
  message?: string
} =>
  Boolean(
    element &&
      !isToolbarErrorElement(element) &&
      ((typeof element.warning_type === "string" &&
        element.warning_type.length > 0) ||
        element.type?.includes("warning")),
  )

export const getOrderedToolbarDiagnostics = <
  T extends {
    type?: string
    error_type?: unknown
    warning_type?: unknown
  },
>(
  elements: T[] = [],
) => {
  const errorElements: T[] = []
  const warningElements: T[] = []

  for (const element of elements) {
    if (isToolbarErrorElement(element)) {
      errorElements.push(element)
    } else if (isToolbarWarningElement(element)) {
      warningElements.push(element)
    }
  }

  return {
    errorElements,
    warningElements,
    diagnosticElements: [...errorElements, ...warningElements],
  }
}

export const getErrorId = (error: any, index: number): string => {
  const explicitIdKeys = [
    "pcb_trace_error_id",
    "pcb_via_clearance_error_id",
    "pcb_component_outside_board_error_id",
    "source_failed_to_create_component_error_id",
    "pcb_error_id",
    "source_part_not_found_warning_id",
    "pcb_connector_not_in_accessible_orientation_warning_id",
    "pcb_manual_edit_conflict_warning_id",
  ]

  for (const key of explicitIdKeys) {
    if (typeof error?.[key] === "string" && error[key].length > 0) {
      return error[key]
    }
  }

  for (const [key, value] of Object.entries(error ?? {})) {
    if (
      (key.endsWith("_error_id") || key.endsWith("_warning_id")) &&
      typeof value === "string" &&
      value.length > 0
    ) {
      return value
    }
  }

  if (isToolbarWarningElement(error)) {
    const warningType = error?.warning_type ?? error?.type ?? "unknown_warning"
    return `warning_${index}_${warningType}_${error?.message?.slice(0, 20)}`
  }

  return `error_${index}_${error?.error_type}_${error?.message?.slice(0, 20)}`
}

export const findErrorElementById = (
  elements: Array<{
    type?: string
    error_type?: unknown
    warning_type?: unknown
  }>,
  errorId: string | null | undefined,
) => {
  if (!errorId) return null

  const directMatch = elements.find((element, index) => {
    if (!isToolbarErrorElement(element) && !isToolbarWarningElement(element)) {
      return false
    }
    return getErrorId(element, index) === errorId
  })
  if (directMatch) return directMatch

  const { diagnosticElements } = getOrderedToolbarDiagnostics(elements)
  return (
    diagnosticElements.find(
      (element, index) => getErrorId(element, index) === errorId,
    ) ?? null
  )
}
