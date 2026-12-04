import {
  cju,
  findBoundsAndCenter,
  getBoardBounds,
} from "@tscircuit/circuit-json-util"
import type { AnyCircuitElement, PcbPanel } from "circuit-json"

const HALF_SIZE_TOLERANCE_MM = 1e-6
const ORIGIN_CENTER_TOLERANCE_MM = 1e-3

export function normalizePcbPanelElement(
  panel: PcbPanel,
  elements: AnyCircuitElement[],
): PcbPanel {
  const { width, height, center } = panel
  if (
    !center ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return panel
  }

  const isHalfSizeOffset =
    Math.abs(center.x - width / 2) < HALF_SIZE_TOLERANCE_MM &&
    Math.abs(center.y - height / 2) < HALF_SIZE_TOLERANCE_MM
  if (!isHalfSizeOffset) return panel

  const db = cju(elements)
  const panelCount = db.pcb_panel.list().length
  const childBoards = db.pcb_board
    .list()
    .filter(
      (board) =>
        board.pcb_panel_id === panel.pcb_panel_id ||
        (!board.pcb_panel_id && panelCount === 1),
    )
    .map((board) => {
      if (!board.outline?.length) return board
      const bounds = getBoardBounds(board)
      return { ...board, ...bounds }
    })

  if (childBoards.length === 0) return panel

  const boardBounds = findBoundsAndCenter(childBoards)
  const boardsMinX = boardBounds.center.x - boardBounds.width / 2
  const boardsMaxX = boardBounds.center.x + boardBounds.width / 2
  const boardsMinY = boardBounds.center.y - boardBounds.height / 2
  const boardsMaxY = boardBounds.center.y + boardBounds.height / 2

  const panelMinX = center.x - width / 2
  const panelMaxX = center.x + width / 2
  const panelMinY = center.y - height / 2
  const panelMaxY = center.y + height / 2

  const fitsCurrentPanel =
    boardsMinX >= panelMinX - HALF_SIZE_TOLERANCE_MM &&
    boardsMaxX <= panelMaxX + HALF_SIZE_TOLERANCE_MM &&
    boardsMinY >= panelMinY - HALF_SIZE_TOLERANCE_MM &&
    boardsMaxY <= panelMaxY + HALF_SIZE_TOLERANCE_MM

  if (fitsCurrentPanel) return panel

  const fitsOriginCenteredPanel =
    boardsMinX >= -width / 2 - HALF_SIZE_TOLERANCE_MM &&
    boardsMaxX <= width / 2 + HALF_SIZE_TOLERANCE_MM &&
    boardsMinY >= -height / 2 - HALF_SIZE_TOLERANCE_MM &&
    boardsMaxY <= height / 2 + HALF_SIZE_TOLERANCE_MM

  const isOriginCenteredBoardGroup =
    (boardsMinX < -HALF_SIZE_TOLERANCE_MM ||
      boardsMinY < -HALF_SIZE_TOLERANCE_MM) &&
    Math.abs(boardBounds.center.x) < ORIGIN_CENTER_TOLERANCE_MM &&
    Math.abs(boardBounds.center.y) < ORIGIN_CENTER_TOLERANCE_MM

  if (fitsOriginCenteredPanel || isOriginCenteredBoardGroup) {
    return {
      ...panel,
      center: { x: 0, y: 0 },
    }
  }

  return panel
}
