import type {
  AnyCircuitElement,
  PcbBoard,
  PcbComponent,
  PcbGroup,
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
} from "./common/guards"

interface Props {
  elements: AnyCircuitElement[]
  highlightedPrimitives: HighlightedPrimitive[]
  transform: Matrix
  containerWidth: number
  containerHeight: number
}

export const BoardAnchorOffsetOverlay = ({
  elements,
  highlightedPrimitives,
  transform,
  containerWidth,
  containerHeight,
}: Props) => {
  const isShowingAnchorOffsets = useGlobalStore(
    (state) => state.is_showing_group_anchor_offsets,
  )

  const hoveredComponentIds = getHoveredComponentIds(highlightedPrimitives)

  if (!isShowingAnchorOffsets && hoveredComponentIds.length === 0) {
    return null
  }

  const boards = elements.filter((el): el is PcbBoard => isPcbBoard(el))
  const components = elements.filter((el): el is PcbComponent =>
    isPcbComponent(el),
  )
  const groups = elements.filter((el): el is PcbGroup => isPcbGroup(el))

  const hoveredGroupIds = new Set<string>()
  for (const componentId of hoveredComponentIds) {
    const component = components.find((c) => c.pcb_component_id === componentId)
    if (!component) continue

    if (
      component.position_mode === "relative_to_group_anchor" &&
      component.positioned_relative_to_pcb_group_id
    ) {
      collectAncestorGroupIds({
        startGroupId: component.positioned_relative_to_pcb_group_id,
        groups,
        collected: hoveredGroupIds,
      })
    }

    if (component.pcb_group_id) {
      collectAncestorGroupIds({
        startGroupId: component.pcb_group_id,
        groups,
        collected: hoveredGroupIds,
      })
    }
  }

  const componentTargets = components
    .map((component) => {
      const boardId =
        component.positioned_relative_to_pcb_board_id ??
        (!component.pcb_group_id &&
        !component.positioned_relative_to_pcb_group_id &&
        component.position_mode !== "packed" &&
        component.position_mode !== "none" &&
        component.position_mode !== "relative_to_another_component"
          ? getPositionedBoardId(component)
          : undefined)
      if (!boardId) return null

      const board = boards.find((b) => b.pcb_board_id === boardId)
      return board ? { component, board, type: "component" as const } : null
    })
    .filter(
      (
        target,
      ): target is {
        component: PcbComponent
        board: PcbBoard
        type: "component"
      } => Boolean(target),
    )

  const groupTargets = groups
    .map((group) => {
      const boardId =
        group.positioned_relative_to_pcb_board_id ??
        (!group.positioned_relative_to_pcb_group_id &&
        group.position_mode !== "packed" &&
        group.position_mode !== "none"
          ? getPositionedBoardId(group)
          : undefined)
      if (!boardId || !getElementAnchorPosition(group)) return null

      const board = boards.find((b) => b.pcb_board_id === boardId)
      return board ? { group, board, type: "group" as const } : null
    })
    .filter(
      (target): target is { group: PcbGroup; board: PcbBoard; type: "group" } =>
        Boolean(target),
    )

  const targets = [...componentTargets, ...groupTargets]

  if (targets.length === 0) return null

  const shouldShowAllTargets = hoveredComponentIds.length === 0

  const targetEntries = targets.filter((target) => {
    if (target.type === "component") {
      return (
        shouldShowAllTargets ||
        hoveredComponentIds.includes(target.component.pcb_component_id)
      )
    }
    return (
      shouldShowAllTargets || hoveredGroupIds.has(target.group.pcb_group_id)
    )
  })

  if (targetEntries.length === 0) return null

  const sharedTargets: AnchorOffsetTarget[] = targetEntries
    .map((target): AnchorOffsetTarget | null => {
      const anchor = getElementAnchorPosition(target.board)
      if (!anchor) return null

      if (target.type === "component") {
        if (!target.component.center) return null
        return {
          id: `${target.board.pcb_board_id}-${target.component.pcb_component_id}-${target.type}`,
          anchor,
          anchor_id: target.board.pcb_board_id,
          target: target.component.center,
          type: "component",
          display_offset_x: target.component.display_offset_x,
          display_offset_y: target.component.display_offset_y,
        }
      }

      const groupAnchor = getElementAnchorPosition(target.group)
      if (!groupAnchor) return null
      return {
        id: `${target.board.pcb_board_id}-${target.group.pcb_group_id}-${target.type}`,
        anchor,
        anchor_id: target.board.pcb_board_id,
        target: groupAnchor,
        type: "group",
        display_offset_x: target.group.display_offset_x,
        display_offset_y: target.group.display_offset_y,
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
