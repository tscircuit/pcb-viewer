import { css } from "@emotion/css"
import type { LayerRef } from "circuit-json"
import type { AnyCircuitElement } from "circuit-json"
import { useHotKey } from "hooks/useHotKey"
import { useIsSmallScreen } from "hooks/useIsSmallScreen"
import { useMobileTouch } from "hooks/useMobileTouch"
import { LAYER_NAME_TO_COLOR } from "lib/Drawer"
import { getCopperLayerRefsFromElements } from "lib/copper-layers"
import { zIndexMap } from "lib/util/z-index-map"
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import packageJson from "../../package.json"
import { useGlobalStore } from "../global-store"
import type {
  PadComponent,
  ViewSchematicComponentEvent,
} from "../lib/get-pad-component"
import type { XRayGroup } from "../lib/x-ray-net"
import { ComponentSearch } from "./ComponentSearch"
import { ToolbarButton, getToolbarButtonStyle } from "./ToolbarButton"
import { ToolbarErrorDropdown } from "./ToolbarErrorDropdown"
import { VisibilityContextMenu } from "./VisibilityContextMenu"

interface Props {
  getComponentAtPoint?: (point: { x: number; y: number }) =>
    | PadComponent
    | undefined
  onViewSchematicComponent?: (event: ViewSchematicComponentEvent) => void
  getNetAtPoint?: (point: { x: number; y: number }) =>
    | { netId: string; displayName: string; groups: XRayGroup[] }
    | undefined
  xRayNetIds?: readonly string[]
  onXRayNetsChange?: (netIds: string[]) => void
  onContextMenuOpenChange?: (open: boolean) => void
  onSearchComponent?: (pcbComponentId: string) => void
  children?: React.ReactNode
  elements?: AnyCircuitElement[]
}

interface LayerButtonProps {
  name: string
  selected?: boolean
  onClick: (
    e: React.MouseEvent<HTMLElement> | React.TouchEvent<HTMLElement>,
  ) => void
}

interface CheckboxMenuItemProps {
  label: string
  checked: boolean
  onClick: () => void
}

interface RadioMenuItemProps {
  label: string
  name: string
  checked: boolean
  onClick: () => void
}

export const LayerButton = ({ name, selected, onClick }: LayerButtonProps) => {
  const { style: touchStyle, ...touchHandlers } = useMobileTouch(onClick)
  return (
    <div
      className={css`
        margin-top: 2px;
        padding: 4px;
        padding-left: 8px;
        padding-right: 18px;
        cursor: pointer;

        &:hover {
          background-color: rgba(255, 255, 255, 0.1);
        }
      `}
      {...touchHandlers}
      style={touchStyle}
    >
      <span style={{ marginRight: 2, opacity: selected ? 1 : 0 }}>•</span>
      <span
        style={{
          marginLeft: 2,
          fontWeight: 500,
          color: (LAYER_NAME_TO_COLOR as any)[name.replace(/-/, "")],
        }}
      >
        {name}
      </span>
    </div>
  )
}

const viewMenuOptionStyle = css`
  margin-top: 2px;
  padding: 4px;
  padding-left: 8px;
  padding-right: 18px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  touch-action: manipulation;

  &:hover {
    background-color: rgba(255, 255, 255, 0.1);
  }
`

const CheckboxMenuItem = ({
  label,
  checked,
  onClick,
}: CheckboxMenuItemProps) => {
  const { onTouchEnd } = useMobileTouch(onClick)
  return (
    <label className={viewMenuOptionStyle} onTouchEnd={onTouchEnd}>
      <input type="checkbox" checked={checked} onChange={onClick} />
      <span style={{ color: "#eee" }}>{label}</span>
    </label>
  )
}

const RadioMenuItem = ({
  label,
  name,
  checked,
  onClick,
}: RadioMenuItemProps) => {
  const { onTouchEnd } = useMobileTouch(onClick)
  return (
    <label className={viewMenuOptionStyle} onTouchEnd={onTouchEnd}>
      <input type="radio" name={name} checked={checked} onChange={onClick} />
      <span style={{ color: "#eee" }}>{label}</span>
    </label>
  )
}

export const ToolbarOverlay = ({
  children,
  elements,
  onSearchComponent,
  onContextMenuOpenChange,
  getNetAtPoint,
  getComponentAtPoint,
  onViewSchematicComponent,
  xRayNetIds = [],
  onXRayNetsChange,
}: Props) => {
  const isSmallScreen = useIsSmallScreen()

  const {
    isMouseOverContainer,
    setIsMouseOverContainer,
    selectedLayer,
    selectLayer,
    viewSettings,
    setIsShowingRatsNest,
    setIsShowingMultipleTracesLength,
    setIsShowingDifferentialPairPhaseSkew,
    setIsShowingAutorouting,
    setIsShowingDrcErrors,
    setIsShowingDrcWarnings,
    setIsShowingCopperPours,
    setIsShowingCourtyards,
    setIsShowingPcbGroups,
    setIsShowingGroupAnchorOffsets,
    setIsShowingSolderMask,
    setIsShowingSilkscreen,
    setIsShowingFabricationNotes,
    setIsShowingPcbNotes,
    setPcbGroupViewMode,
    setHoveredErrorId,
    setFocusedErrorId,
  } = useGlobalStore((s) => ({
    isMouseOverContainer: s.is_mouse_over_container,
    setIsMouseOverContainer: s.setIsMouseOverContainer,
    selectedLayer: s.selected_layer,
    selectLayer: s.selectLayer,
    viewSettings: {
      is_showing_rats_nest: s.is_showing_rats_nest,
      is_showing_multiple_traces_length: s.is_showing_multiple_traces_length,
      is_showing_differential_pair_phase_skew:
        s.is_showing_differential_pair_phase_skew,
      is_showing_autorouting: s.is_showing_autorouting,
      is_showing_drc_errors: s.is_showing_drc_errors,
      is_showing_drc_warnings: s.is_showing_drc_warnings,
      is_showing_copper_pours: s.is_showing_copper_pours,
      is_showing_courtyards: s.is_showing_courtyards,
      is_showing_pcb_groups: s.is_showing_pcb_groups,
      is_showing_group_anchor_offsets: s.is_showing_group_anchor_offsets,
      is_showing_solder_mask: s.is_showing_solder_mask,
      is_showing_silkscreen: s.is_showing_silkscreen,
      is_showing_fabrication_notes: s.is_showing_fabrication_notes,
      is_showing_pcb_notes: s.is_showing_pcb_notes,
      pcb_group_view_mode: s.pcb_group_view_mode,
    },
    setIsShowingRatsNest: s.setIsShowingRatsNest,
    setIsShowingMultipleTracesLength: s.setIsShowingMultipleTracesLength,
    setIsShowingDifferentialPairPhaseSkew:
      s.setIsShowingDifferentialPairPhaseSkew,
    setIsShowingAutorouting: s.setIsShowingAutorouting,
    setIsShowingDrcErrors: s.setIsShowingDrcErrors,
    setIsShowingDrcWarnings: s.setIsShowingDrcWarnings,
    setIsShowingCopperPours: s.setIsShowingCopperPours,
    setIsShowingCourtyards: s.setIsShowingCourtyards,
    setIsShowingPcbGroups: s.setIsShowingPcbGroups,
    setIsShowingGroupAnchorOffsets: s.setIsShowingGroupAnchorOffsets,
    setIsShowingSolderMask: s.setIsShowingSolderMask,
    setIsShowingSilkscreen: s.setIsShowingSilkscreen,
    setIsShowingFabricationNotes: s.setIsShowingFabricationNotes,
    setIsShowingPcbNotes: s.setIsShowingPcbNotes,
    setPcbGroupViewMode: s.setPcbGroupViewMode,
    setHoveredErrorId: s.setHoveredErrorId,
    setFocusedErrorId: s.setFocusedErrorId,
  }))

  const [contextMenuPosition, setContextMenuPosition] = useState<{
    x: number
    y: number
  } | null>(null)
  const [contextGroups, setContextGroups] = useState<XRayGroup[]>([])
  const [contextNetId, setContextNetId] = useState<string>()
  const [contextNetDisplayName, setContextNetDisplayName] = useState("Net")
  const [contextComponent, setContextComponent] = useState<PadComponent>()
  const componentAtEvent = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return getComponentAtPoint?.({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
  }
  const pointerStart = useRef<{ x: number; y: number } | null>(null)
  const inEditMode = useGlobalStore((s) => s.in_edit_mode)
  const netAtEvent = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return getNetAtPoint?.({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
  }
  const closeContextMenu = useCallback(() => {
    setContextMenuPosition(null)
    onContextMenuOpenChange?.(false)
  }, [onContextMenuOpenChange])
  const [isViewMenuOpen, setViewMenuOpen] = useState(false)
  const viewMenuId = useId()
  const viewMenuButtonRef = useRef<HTMLButtonElement>(null)
  const [isLayerMenuOpen, setLayerMenuOpen] = useState(false)
  const [isErrorsOpen, setErrorsOpen] = useState(false)
  const [measureToolArmed, setMeasureToolArmed] = useState(false)
  const [boundsToolArmed, setBoundsToolArmed] = useState(false)

  useEffect(() => {
    const arm = () => setMeasureToolArmed(true)
    const disarm = () => setMeasureToolArmed(false)
    const armBounds = () => setBoundsToolArmed(true)
    const disarmBounds = () => setBoundsToolArmed(false)
    window.addEventListener("arm-dimension-tool", arm)
    window.addEventListener("disarm-dimension-tool", disarm)
    window.addEventListener("arm-bounds-tool", armBounds)
    window.addEventListener("disarm-bounds-tool", disarmBounds)
    return () => {
      window.removeEventListener("arm-dimension-tool", arm)
      window.removeEventListener("disarm-dimension-tool", disarm)
      window.removeEventListener("arm-bounds-tool", armBounds)
      window.removeEventListener("disarm-bounds-tool", disarmBounds)
    }
  }, [])

  const availableLayers = useMemo(
    () => getCopperLayerRefsFromElements(elements ?? []),
    [elements],
  )

  const processedLayers = availableLayers

  const hasRunInitialMouseCheck = useRef(false)
  const hotkeyBoundaryRef = useRef<HTMLDivElement>(null)

  const hotKeyCallbacks = {
    "1": availableLayers[0]
      ? () => selectLayer(availableLayers[0] as LayerRef)
      : () => {},
    "2": availableLayers[1]
      ? () => selectLayer(availableLayers[1] as LayerRef)
      : () => {},
    "3": availableLayers[2]
      ? () => selectLayer(availableLayers[2] as LayerRef)
      : () => {},
    "4": availableLayers[3]
      ? () => selectLayer(availableLayers[3] as LayerRef)
      : () => {},
    "5": availableLayers[4]
      ? () => selectLayer(availableLayers[4] as LayerRef)
      : () => {},
    "6": availableLayers[5]
      ? () => selectLayer(availableLayers[5] as LayerRef)
      : () => {},
    "7": availableLayers[6]
      ? () => selectLayer(availableLayers[6] as LayerRef)
      : () => {},
    "8": availableLayers[7]
      ? () => selectLayer(availableLayers[7] as LayerRef)
      : () => {},
    "9": availableLayers[8]
      ? () => selectLayer(availableLayers[8] as LayerRef)
      : () => {},
    "0": availableLayers[9]
      ? () => selectLayer(availableLayers[9] as LayerRef)
      : () => {},
  }

  useHotKey("1", hotKeyCallbacks["1"], hotkeyBoundaryRef)
  useHotKey("2", hotKeyCallbacks["2"], hotkeyBoundaryRef)
  useHotKey("3", hotKeyCallbacks["3"], hotkeyBoundaryRef)
  useHotKey("4", hotKeyCallbacks["4"], hotkeyBoundaryRef)
  useHotKey("5", hotKeyCallbacks["5"], hotkeyBoundaryRef)
  useHotKey("6", hotKeyCallbacks["6"], hotkeyBoundaryRef)
  useHotKey("7", hotKeyCallbacks["7"], hotkeyBoundaryRef)
  useHotKey("8", hotKeyCallbacks["8"], hotkeyBoundaryRef)
  useHotKey("9", hotKeyCallbacks["9"], hotkeyBoundaryRef)
  useHotKey("0", hotKeyCallbacks["0"], hotkeyBoundaryRef)

  useLayoutEffect(() => {
    if (hasRunInitialMouseCheck.current) return
    hasRunInitialMouseCheck.current = true

    const checkMousePosition = (e: MouseEvent) => {
      if (hotkeyBoundaryRef.current) {
        const rect = hotkeyBoundaryRef.current.getBoundingClientRect()
        const isInside =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom

        if (isInside) {
          setIsMouseOverContainer(true)
        }
      }
      document.removeEventListener("mousemove", checkMousePosition)
    }

    document.addEventListener("mousemove", checkMousePosition)
    return () => {
      document.removeEventListener("mousemove", checkMousePosition)
    }
  }, [setIsMouseOverContainer])

  const handleMouseEnter = useCallback(() => {
    setIsMouseOverContainer(true)
  }, [setIsMouseOverContainer])

  const handleMouseMove = useCallback(() => {
    if (!isMouseOverContainer) {
      setIsMouseOverContainer(true)
    }
  }, [isMouseOverContainer, setIsMouseOverContainer])

  const handleMouseLeave = useCallback(() => {
    setIsMouseOverContainer(false)
    setLayerMenuOpen(false)
    setViewMenuOpen(false)
    setErrorsOpen(false)
  }, [setIsMouseOverContainer])

  const handleLayerMenuToggle = useCallback(() => {
    setLayerMenuOpen(!isLayerMenuOpen)
  }, [isLayerMenuOpen])

  const handleErrorsToggle = useCallback(() => {
    const newErrorsOpen = !isErrorsOpen
    setErrorsOpen(newErrorsOpen)
    if (newErrorsOpen) {
      setViewMenuOpen(false)
    }
    if (!newErrorsOpen) {
      setHoveredErrorId(null)
    }
  }, [isErrorsOpen, setHoveredErrorId])

  const closeErrorsMenu = useCallback(() => {
    setErrorsOpen(false)
  }, [])

  const handleRatsNestToggle = useCallback(() => {
    setIsShowingRatsNest(!viewSettings.is_showing_rats_nest)
  }, [viewSettings.is_showing_rats_nest, setIsShowingRatsNest])

  const handleMeasureToolClick = useCallback(() => {
    setMeasureToolArmed(true)
    setBoundsToolArmed(false)
    window.dispatchEvent(new Event("arm-dimension-tool"))
  }, [])

  const handleBoundsToolClick = useCallback(() => {
    setBoundsToolArmed(true)
    setMeasureToolArmed(false)
    window.dispatchEvent(new Event("arm-bounds-tool"))
  }, [])

  const handleViewMenuToggle = useCallback(() => {
    const newViewMenuOpen = !isViewMenuOpen
    setViewMenuOpen(newViewMenuOpen)
    if (newViewMenuOpen) {
      setErrorsOpen(false)
    }
  }, [isViewMenuOpen])
  // The canvas pan listener cancels native touch clicks.
  const { onClick: onViewMenuClick, onTouchEnd: onViewMenuTouchEnd } =
    useMobileTouch(handleViewMenuToggle)

  const stopCanvasInteractionPropagation = useCallback(
    (
      event:
        | React.MouseEvent<HTMLElement>
        | React.TouchEvent<HTMLElement>
        | React.WheelEvent<HTMLElement>
        | React.PointerEvent<HTMLElement>,
    ) => {
      event.stopPropagation()
    },
    [],
  )

  return (
    <div
      ref={hotkeyBoundaryRef}
      onPointerDownCapture={(event) => {
        if (!(event.target as HTMLElement).closest("[data-view-menu]")) {
          setViewMenuOpen(false)
        }
      }}
      onPointerDown={(event) => {
        pointerStart.current = { x: event.clientX, y: event.clientY }
      }}
      onClick={(event) => {
        if (
          event.detail > 1 ||
          inEditMode ||
          measureToolArmed ||
          boundsToolArmed ||
          (event.target as HTMLElement).closest(
            "button, input, select, [role=menu]",
          )
        )
          return
        const start = pointerStart.current
        if (
          !start ||
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
        )
          return
        const hit = netAtEvent(event)
        const component = componentAtEvent(event)
        if (!hit && !component) return
        const net = hit?.netId
        if (net && xRayNetIds.includes(net)) {
          onXRayNetsChange?.(xRayNetIds.filter((id) => id !== net))
          closeContextMenu()
        } else {
          setContextNetId(net)
          setContextNetDisplayName(hit?.displayName ?? "Net")
          setContextGroups(hit?.groups ?? [])
          setContextComponent(component)
          onContextMenuOpenChange?.(true)
          setContextMenuPosition({ x: event.clientX, y: event.clientY })
        }
      }}
      onDoubleClick={() => {
        onXRayNetsChange?.([])
        closeContextMenu()
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const hit = netAtEvent(event)
        setContextComponent(componentAtEvent(event))
        setContextNetId(hit?.netId)
        setContextNetDisplayName(hit?.displayName ?? "Net")
        setContextGroups(hit?.groups ?? [])
        onContextMenuOpenChange?.(true)
        setContextMenuPosition({ x: event.clientX, y: event.clientY })
      }}
      style={{ position: "relative", zIndex: "999 !important" }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
    >
      {children}
      {contextMenuPosition && (
        <VisibilityContextMenu
          position={contextMenuPosition}
          component={contextComponent}
          onViewSchematicComponent={onViewSchematicComponent}
          onClose={closeContextMenu}
          xRayDisplayName={contextNetDisplayName}
          xRayGroups={contextGroups.filter((group) =>
            group.netIds.some((id) => !xRayNetIds.includes(id)),
          )}
          onXRayGroup={(group) =>
            onXRayNetsChange?.([...new Set([...xRayNetIds, ...group.netIds])])
          }
          onXRayNet={
            contextNetId && !xRayNetIds.includes(contextNetId)
              ? () => onXRayNetsChange?.([...xRayNetIds, contextNetId])
              : undefined
          }
          onExitXRayNet={
            xRayNetIds.length > 0 ? () => onXRayNetsChange?.([]) : undefined
          }
        />
      )}
      <div
        style={{
          position: "absolute",
          bottom: 4,
          right: 8,
          pointerEvents: "none",
          color: "white",
          fontSize: 11,
          opacity: isMouseOverContainer ? 0.5 : 0,
          transition: "opacity 1s",
          transitionDelay: "2s",
          fontFamily: "sans-serif",
        }}
      >
        @tscircuit/pcb-viewer@{packageJson.version}
      </div>
      <div
        data-toolbar-overlay
        className={css`&:focus-within { opacity: 1 !important; }`}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onMouseDown={stopCanvasInteractionPropagation}
        onMouseMove={stopCanvasInteractionPropagation}
        onMouseUp={stopCanvasInteractionPropagation}
        onPointerDown={stopCanvasInteractionPropagation}
        onPointerMove={stopCanvasInteractionPropagation}
        onPointerUp={stopCanvasInteractionPropagation}
        onWheel={stopCanvasInteractionPropagation}
        style={{
          position: "absolute",
          opacity: isSmallScreen ? 1 : isMouseOverContainer ? 1 : 0,
          top: 16,
          left: 16,
          right: isSmallScreen ? 16 : "auto",
          transition: isMouseOverContainer
            ? "opacity 100ms linear"
            : "opacity 300ms linear",
          zIndex: zIndexMap.toolbarOverlay,
          color: "red",
          display: "flex",
          flexWrap: "wrap",
          maxWidth: "550px",
          gap: 4,
          fontSize: 12,
          fontFamily: "sans-serif",
        }}
      >
        <ToolbarButton
          isSmallScreen={isSmallScreen}
          onClick={handleLayerMenuToggle}
          onMouseLeave={() => {
            if (isLayerMenuOpen) {
              setLayerMenuOpen(false)
            }
          }}
        >
          <div>
            layer:{" "}
            <span
              style={{
                marginLeft: 2,
                fontWeight: 500,
                color: (LAYER_NAME_TO_COLOR as any)[selectedLayer as string],
              }}
            >
              {selectedLayer as string}
            </span>
          </div>
          {isLayerMenuOpen && (
            <div style={{ marginTop: 4, minWidth: 120 }}>
              {processedLayers.map((layer) => (
                <LayerButton
                  key={layer}
                  name={layer}
                  selected={layer === selectedLayer}
                  onClick={() => {
                    selectLayer(layer as LayerRef)
                  }}
                />
              ))}
            </div>
          )}
        </ToolbarButton>
        {onSearchComponent && (
          <ComponentSearch
            elements={elements ?? []}
            onSelect={onSearchComponent}
          />
        )}
        <ToolbarErrorDropdown
          elements={elements}
          isOpen={isErrorsOpen}
          isSmallScreen={isSmallScreen}
          onToggle={handleErrorsToggle}
          onClose={closeErrorsMenu}
          setHoveredErrorId={setHoveredErrorId}
          setFocusedErrorId={setFocusedErrorId}
        />
        <ToolbarButton
          isSmallScreen={isSmallScreen}
          style={{}}
          onClick={handleRatsNestToggle}
        >
          <div>
            {viewSettings.is_showing_rats_nest ? "✖ " : ""}
            Rats Nest
          </div>
        </ToolbarButton>

        <ToolbarButton
          isSmallScreen={isSmallScreen}
          style={measureToolArmed ? { backgroundColor: "#444" } : {}}
          onClick={handleMeasureToolClick}
        >
          <div>📏</div>
        </ToolbarButton>

        <ToolbarButton
          isSmallScreen={isSmallScreen}
          style={boundsToolArmed ? { backgroundColor: "#444" } : {}}
          onClick={handleBoundsToolClick}
        >
          <div>Bounds</div>
        </ToolbarButton>

        <div
          data-view-menu
          style={{ ...getToolbarButtonStyle(isSmallScreen), padding: 0 }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !isViewMenuOpen) return
            event.preventDefault()
            event.stopPropagation()
            setViewMenuOpen(false)
            viewMenuButtonRef.current?.focus()
          }}
        >
          <div>
            <button
              ref={viewMenuButtonRef}
              type="button"
              aria-expanded={isViewMenuOpen}
              aria-controls={isViewMenuOpen ? viewMenuId : undefined}
              onClick={(event) => {
                if (event.detail === 0) handleViewMenuToggle()
                else onViewMenuClick(event)
              }}
              onTouchEnd={onViewMenuTouchEnd}
              className={css`
                &:focus-visible {
                  outline: 2px solid #eee;
                  outline-offset: -2px;
                }
              `}
              style={{
                ...getToolbarButtonStyle(isSmallScreen),
                backgroundColor: "transparent",
                border: 0,
                display: "flex",
                alignItems: "center",
                gap: "4px",
                fontFamily: "inherit",
                width: "100%",
                touchAction: "manipulation",
              }}
            >
              View
              <span
                aria-hidden="true"
                style={{
                  fontSize: "8px",
                  transform: isViewMenuOpen ? "rotate(180deg)" : "rotate(0)",
                  transition: "transform 0.1s ease",
                  display: "inline-block",
                }}
              >
                ▼
              </span>
            </button>
            {isViewMenuOpen && (
              <div
                id={viewMenuId}
                style={{
                  margin: `0 ${isSmallScreen ? 8 : 6}px 4px`,
                  minWidth: 120,
                }}
              >
                <CheckboxMenuItem
                  label="Show All Trace Lengths"
                  checked={viewSettings.is_showing_multiple_traces_length}
                  onClick={() => {
                    setIsShowingMultipleTracesLength(
                      !viewSettings.is_showing_multiple_traces_length,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show Differential Pair Phase Skew"
                  checked={viewSettings.is_showing_differential_pair_phase_skew}
                  onClick={() => {
                    setIsShowingDifferentialPairPhaseSkew(
                      !viewSettings.is_showing_differential_pair_phase_skew,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show Autorouting Animation"
                  checked={viewSettings.is_showing_autorouting}
                  onClick={() => {
                    setIsShowingAutorouting(
                      !viewSettings.is_showing_autorouting,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show DRC Errors"
                  checked={viewSettings.is_showing_drc_errors}
                  onClick={() => {
                    setIsShowingDrcErrors(!viewSettings.is_showing_drc_errors)
                  }}
                />
                <CheckboxMenuItem
                  label="Show DRC Warnings"
                  checked={viewSettings.is_showing_drc_warnings}
                  onClick={() => {
                    setIsShowingDrcWarnings(
                      !viewSettings.is_showing_drc_warnings,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show Copper Pours"
                  checked={viewSettings.is_showing_copper_pours}
                  onClick={() => {
                    setIsShowingCopperPours(
                      !viewSettings.is_showing_copper_pours,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show Courtyards"
                  checked={viewSettings.is_showing_courtyards}
                  onClick={() => {
                    setIsShowingCourtyards(!viewSettings.is_showing_courtyards)
                  }}
                />
                <CheckboxMenuItem
                  label="Show Solder Mask"
                  checked={viewSettings.is_showing_solder_mask}
                  onClick={() => {
                    setIsShowingSolderMask(!viewSettings.is_showing_solder_mask)
                  }}
                />
                <CheckboxMenuItem
                  label="Show Silkscreen"
                  checked={viewSettings.is_showing_silkscreen}
                  onClick={() => {
                    setIsShowingSilkscreen(!viewSettings.is_showing_silkscreen)
                  }}
                />
                <CheckboxMenuItem
                  label="Show Fabrication Notes"
                  checked={viewSettings.is_showing_fabrication_notes}
                  onClick={() => {
                    setIsShowingFabricationNotes(
                      !viewSettings.is_showing_fabrication_notes,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show PCB Notes"
                  checked={viewSettings.is_showing_pcb_notes}
                  onClick={() => {
                    setIsShowingPcbNotes(!viewSettings.is_showing_pcb_notes)
                  }}
                />
                <CheckboxMenuItem
                  label="Show Group Anchor Offsets"
                  checked={viewSettings.is_showing_group_anchor_offsets}
                  onClick={() => {
                    setIsShowingGroupAnchorOffsets(
                      !viewSettings.is_showing_group_anchor_offsets,
                    )
                  }}
                />
                <CheckboxMenuItem
                  label="Show PCB Groups"
                  checked={viewSettings.is_showing_pcb_groups}
                  onClick={() => {
                    setIsShowingPcbGroups(!viewSettings.is_showing_pcb_groups)
                  }}
                />
                {viewSettings.is_showing_pcb_groups && (
                  <div style={{ marginLeft: 16 }}>
                    <RadioMenuItem
                      label="Show All Groups"
                      name={`${viewMenuId}-group-mode`}
                      checked={viewSettings.pcb_group_view_mode === "all"}
                      onClick={() => {
                        setPcbGroupViewMode("all")
                      }}
                    />
                    <RadioMenuItem
                      label="Show Named Groups"
                      name={`${viewMenuId}-group-mode`}
                      checked={
                        viewSettings.pcb_group_view_mode === "named_only"
                      }
                      onClick={() => {
                        setPcbGroupViewMode("named_only")
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
