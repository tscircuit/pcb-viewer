import type {
  AnyCircuitElement,
  PcbBoard,
  PcbComponent,
  PcbGroup,
  PcbPanel,
  Point,
} from "circuit-json"

export const isPcbComponent = (
  element?: AnyCircuitElement,
): element is PcbComponent => element?.type === "pcb_component"

export const isPcbGroup = (element?: AnyCircuitElement): element is PcbGroup =>
  element?.type === "pcb_group"

export const isPcbPanel = (element?: AnyCircuitElement): element is PcbPanel =>
  element?.type === "pcb_panel"

export const isPcbBoard = (element?: AnyCircuitElement): element is PcbBoard =>
  element?.type === "pcb_board"

export type BoardAnchoredComponent = PcbComponent & {
  positioned_relative_to_pcb_board_id?: string
}

export const isBoardAnchoredComponent = (
  component: PcbComponent,
): component is BoardAnchoredComponent =>
  "positioned_relative_to_pcb_board_id" in component

export const getElementAnchorPosition = (element: {
  center?: Point
  anchor_position?: Point
}): Point | undefined => element.anchor_position ?? element.center

export const getPositionedBoardId = (element: {
  positioned_relative_to_pcb_board_id?: string
  pcb_board_id?: string
}): string | undefined =>
  element.positioned_relative_to_pcb_board_id ?? element.pcb_board_id

export const getHoveredComponentIds = (
  highlightedPrimitives: ReadonlyArray<{
    _element: AnyCircuitElement
    _parent_pcb_component?: AnyCircuitElement
  }>,
): string[] =>
  highlightedPrimitives
    .map((primitive) => {
      if (isPcbComponent(primitive._parent_pcb_component)) {
        return primitive._parent_pcb_component.pcb_component_id
      }
      if (isPcbComponent(primitive._element)) {
        return primitive._element.pcb_component_id
      }
      return null
    })
    .filter((id): id is string => Boolean(id))

export const collectAncestorGroupIds = (params: {
  startGroupId: string
  groups: PcbGroup[]
  collected: Set<string>
}): void => {
  if (params.collected.has(params.startGroupId)) return
  params.collected.add(params.startGroupId)

  const group = params.groups.find(
    (g) => g.pcb_group_id === params.startGroupId,
  )
  if (
    group?.position_mode === "relative_to_group_anchor" &&
    group.positioned_relative_to_pcb_group_id
  ) {
    collectAncestorGroupIds({
      startGroupId: group.positioned_relative_to_pcb_group_id,
      groups: params.groups,
      collected: params.collected,
    })
  }
}
