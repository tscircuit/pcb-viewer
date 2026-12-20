import { getErrorId, isToolbarWarningElement } from "lib/util/get-error-id"

export const formatToolbarDiagnosticLabel = ({
  errorCount,
  warningCount,
}: {
  errorCount: number
  warningCount: number
}): string => {
  if (errorCount > 0 && warningCount > 0) {
    const errorWord = errorCount === 1 ? "error" : "errors"
    const warningWord = warningCount === 1 ? "warning" : "warnings"
    return `${errorCount} ${errorWord}, ${warningCount} ${warningWord}`
  }

  if (errorCount === 0 && warningCount > 0) {
    return `${warningCount} ${warningCount === 1 ? "warning" : "warnings"}`
  }

  return `${errorCount} errors`
}

export const groupErrorsByType = <
  T extends {
    type?: string
    error_type?: string
    warning_type?: string
  },
>(
  errors: T[],
) => {
  const groups = new Map<
    string,
    {
      severity: "error" | "warning"
      errors: { error: T; index: number; errorId: string }[]
    }
  >()

  errors.forEach((error, index) => {
    const isWarning = isToolbarWarningElement(error)
    const errorType = isWarning
      ? error.warning_type || error.type || "unknown_warning"
      : error.error_type || error.type || "unknown_error"
    const existingGroup = groups.get(errorType) || {
      severity: isWarning ? "warning" : "error",
      errors: [],
    }

    existingGroup.errors.push({
      error,
      index,
      errorId: getErrorId(error, index),
    })

    groups.set(errorType, existingGroup)
  })

  return Array.from(groups.entries()).map(([errorType, group]) => ({
    errorType,
    severity: group.severity,
    errors: group.errors,
  }))
}
