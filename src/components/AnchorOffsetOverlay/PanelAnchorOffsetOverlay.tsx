import type {
  AnyCircuitElement,
  PcbBoard,
  PcbComponent,
  PcbGroup,
  PcbPanel,
} from "circuit-json"
import type { Matrix } from "transformation-matrix"
import { useGlobalStore } from "../../global-store"
import type { HighlightedPrimitive } from "../MouseElementTracker"
import {
  AnchorOffsetOverlay,
  type AnchorOffsetTarget,
} from "./AnchorOffsetOverlay"
import {
  collectAncestorGroupIds,
  getElementAnchorPosition,
  getHoveredComponentIds,
  getPositionedBoardId,
  isPcbBoard,
  isPcbComponent,
  isPcbGroup,
  isPcbPanel,
} from "./common/guards"

interface PanelAnchorOffsetOverlayProps {
  elements: AnyCircuitElement[]
  highlightedPrimitives: HighlightedPrimitive[]
  transform: Matrix
  containerWidth: number
  containerHeight: number
}

export const PanelAnchorOffsetOverlay = ({
  elements,
  highlightedPrimitives,
  transform,
  containerWidth,
  containerHeight,
}: PanelAnchorOffsetOverlayProps) => {
  const isShowingAnchorOffsets = useGlobalStore(
    (state) => state.is_showing_group_anchor_offsets,
  )

  const panels = elements.filter((el): el is PcbPanel => isPcbPanel(el))
  const boards = elements.filter((el): el is PcbBoard => isPcbBoard(el))
  const components = elements.filter((el): el is PcbComponent =>
    isPcbComponent(el),
  )
  const groups = elements.filter((el): el is PcbGroup => isPcbGroup(el))

  const hoveredBoardIdSet = new Set<string>()
  for (const primitive of highlightedPrimitives) {
    if (isPcbBoard(primitive._element)) {
      hoveredBoardIdSet.add(primitive._element.pcb_board_id)
    }
  }

  const hoveredComponentIds = getHoveredComponentIds(highlightedPrimitives)
  const panelizedBoards = boards.filter((board) => Boolean(board.pcb_panel_id))

  for (const componentId of hoveredComponentIds) {
    const component = components.find((c) => c.pcb_component_id === componentId)
    if (!component) continue

    const directBoardId = getPositionedBoardId(component)
    if (directBoardId) {
      hoveredBoardIdSet.add(directBoardId)
    }

    const ancestorGroupIds = new Set<string>()
    if (
      component.position_mode === "relative_to_group_anchor" &&
      component.positioned_relative_to_pcb_group_id
    ) {
      collectAncestorGroupIds({
        startGroupId: component.positioned_relative_to_pcb_group_id,
        groups,
        collected: ancestorGroupIds,
      })
    }
    if (component.pcb_group_id) {
      collectAncestorGroupIds({
        startGroupId: component.pcb_group_id,
        groups,
        collected: ancestorGroupIds,
      })
    }

    for (const groupId of ancestorGroupIds) {
      const group = groups.find((g) => g.pcb_group_id === groupId)
      const groupBoardId = group ? getPositionedBoardId(group) : undefined
      if (groupBoardId) {
        hoveredBoardIdSet.add(groupBoardId)
      }
    }

    if (component.center) {
      for (const board of panelizedBoards) {
        if (
          board.center &&
          board.width !== undefined &&
          board.height !== undefined &&
          Math.abs(component.center.x - board.center.x) <= board.width / 2 &&
          Math.abs(component.center.y - board.center.y) <= board.height / 2
        ) {
          hoveredBoardIdSet.add(board.pcb_board_id)
        }
      }
    }
  }

  const hoveredBoardIds = Array.from(hoveredBoardIdSet)

  if (!isShowingAnchorOffsets && hoveredBoardIds.length === 0) {
    return null
  }

  const boardTargets = boards
    .map((board) => {
      const panelId = board.pcb_panel_id
      if (!panelId || board.position_mode === "none") return null

      const panel = panels.find((p) => p.pcb_panel_id === panelId)
      return panel ? { board, panel, type: "board" as const } : null
    })
    .filter(
      (
        target,
      ): target is {
        board: PcbBoard
        panel: PcbPanel
        type: "board"
      } => Boolean(target),
    )

  if (boardTargets.length === 0) return null

  const shouldShowAllTargets = hoveredBoardIds.length === 0

  const targetEntries = boardTargets.filter((target) => {
    return (
      shouldShowAllTargets ||
      hoveredBoardIds.includes(target.board.pcb_board_id)
    )
  })

  if (targetEntries.length === 0) return null

  const sharedTargets: AnchorOffsetTarget[] = targetEntries
    .map((target): AnchorOffsetTarget | null => {
      const anchor = getElementAnchorPosition(target.panel)
      const boardAnchor = getElementAnchorPosition(target.board)
      if (!anchor || !boardAnchor) return null
      return {
        id: `${target.panel.pcb_panel_id}-${target.board.pcb_board_id}-${target.type}`,
        anchor,
        anchor_id: target.panel.pcb_panel_id,
        target: boardAnchor,
        type: "board",
        display_offset_x: target.board.display_offset_x,
        display_offset_y: target.board.display_offset_y,
      }
    })
    .filter((t): t is AnchorOffsetTarget => Boolean(t))

  return (
    <AnchorOffsetOverlay
      targets={sharedTargets}
      transform={transform}
      containerWidth={containerWidth}
      containerHeight={containerHeight}
    />
  )
}
