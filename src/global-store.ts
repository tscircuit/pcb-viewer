import {
  createStore as createZustandStore,
  useStore as useZustandStore,
} from "zustand"
import { StoreContext } from "./components/ContextProviders"
import type { LayerRef } from "circuit-json"
import { useContext } from "react"
import {
  getStoredBoolean,
  getStoredNumber,
  getStoredString,
  setStoredBoolean,
  setStoredNumber,
  setStoredString,
  STORAGE_KEYS,
} from "./hooks/useLocalStorage"

export interface State {
  copper_pour_opacity: number
  setCopperPourOpacity: (opacity: number) => void

  hidden_layer_opacity: number
  setHiddenLayerOpacity: (opacity: number) => void

  selected_layer: LayerRef

  pcb_viewer_id: string

  in_edit_mode: boolean
  in_move_footprint_mode: boolean
  is_mouse_over_container: boolean
  is_moving_component: boolean
  is_showing_autorouting: boolean
  is_showing_drc_errors: boolean
  is_showing_drc_warnings: boolean

  is_showing_multiple_traces_length: boolean
  is_showing_rats_nest: boolean
  is_showing_copper_pours: boolean
  is_showing_courtyards: boolean
  is_showing_pcb_groups: boolean
  is_showing_group_anchor_offsets: boolean
  is_showing_solder_mask: boolean
  is_showing_silkscreen: boolean
  is_showing_fabrication_notes: boolean
  is_showing_pcb_notes: boolean
  is_showing_differential_pair_phase_skew: boolean
  is_snapping_enabled: boolean
  snap_threshold_px: number
  pcb_group_view_mode: "all" | "named_only"

  hovered_error_id: string | null
  focused_error_id: string | null

  selectLayer: (layer: LayerRef) => void
  setEditMode: (mode: "off" | "move_footprint") => void
  setIsMovingComponent: (is_moving: boolean) => void
  setIsShowingRatsNest: (is_showing: boolean) => void
  setIsMouseOverContainer: (is_focused: boolean) => void
  setIsShowingAutorouting: (is_showing: boolean) => void
  setIsShowingMultipleTracesLength: (is_showing: boolean) => void
  setIsShowingDrcErrors: (is_showing: boolean) => void
  setIsShowingDrcWarnings: (is_showing: boolean) => void
  setIsShowingCopperPours: (is_showing: boolean) => void
  setIsShowingCourtyards: (is_showing: boolean) => void
  setIsShowingPcbGroups: (is_showing: boolean) => void
  setIsShowingGroupAnchorOffsets: (is_showing: boolean) => void
  setIsShowingSolderMask: (is_showing: boolean) => void
  setIsShowingSilkscreen: (is_showing: boolean) => void
  setIsShowingFabricationNotes: (is_showing: boolean) => void
  setIsShowingPcbNotes: (is_showing: boolean) => void
  setIsShowingDifferentialPairPhaseSkew: (is_showing: boolean) => void
  setIsSnappingEnabled: (enabled: boolean) => void
  setSnapThresholdPx: (thresholdPx: number) => void
  setPcbGroupViewMode: (mode: "all" | "named_only") => void
  setHoveredErrorId: (errorId: string | null) => void
  setFocusedErrorId: (errorId: string | null) => void
}

export type StateProps = {
  [key in keyof State]: State[key] extends boolean ? boolean : never
}

const DEFAULT_PCB_GROUP_VIEW_MODE: "all" | "named_only" =
  process.env.NODE_ENV !== "production" ? "named_only" : "all"

export const createStore = (
  initialState: Partial<StateProps> = {},
  disablePcbGroups = false,
) =>
  createZustandStore<State>(
    (set) =>
      ({
        copper_pour_opacity: Math.max(
          0,
          Math.min(1, getStoredNumber(STORAGE_KEYS.COPPER_POUR_OPACITY, 1)),
        ),
        setCopperPourOpacity: (opacity) => {
          if (!Number.isFinite(opacity)) return
          const value = Math.max(0, Math.min(1, opacity))
          setStoredNumber(STORAGE_KEYS.COPPER_POUR_OPACITY, value)
          set({ copper_pour_opacity: value })
        },
        hidden_layer_opacity: Math.max(
          0,
          Math.min(1, getStoredNumber(STORAGE_KEYS.HIDDEN_LAYER_OPACITY, 0.2)),
        ),
        setHiddenLayerOpacity: (opacity) => {
          if (!Number.isFinite(opacity)) return
          const value = Math.max(0, Math.min(1, opacity))
          setStoredNumber(STORAGE_KEYS.HIDDEN_LAYER_OPACITY, value)
          set({ hidden_layer_opacity: value })
        },
        selected_layer: "top",

        pcb_viewer_id: `pcb_viewer_${Math.random().toString().slice(2, 10)}`,

        in_edit_mode: false,
        in_move_footprint_mode: false,

        is_moving_component: false,
        is_mouse_over_container: false,

        is_showing_multiple_traces_length: false,
        is_showing_rats_nest: false,
        is_showing_autorouting: true,
        is_showing_drc_errors: true,
        is_showing_drc_warnings: true,
        is_showing_copper_pours: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_COPPER_POURS,
          true,
        ),
        is_showing_courtyards: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_COURTYARDS,
          true,
        ),
        is_showing_pcb_groups: disablePcbGroups
          ? false
          : getStoredBoolean(STORAGE_KEYS.IS_SHOWING_PCB_GROUPS, true),
        is_showing_group_anchor_offsets: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_GROUP_ANCHOR_OFFSETS,
          false,
        ),
        is_showing_solder_mask: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_SOLDER_MASK,
          false,
        ),
        is_showing_silkscreen: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_SILKSCREEN,
          true,
        ),
        is_showing_fabrication_notes: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_FABRICATION_NOTES,
          false,
        ),
        is_showing_pcb_notes: getStoredBoolean(
          STORAGE_KEYS.IS_SHOWING_PCB_NOTES,
          true,
        ),
        is_showing_differential_pair_phase_skew: false,
        is_snapping_enabled: getStoredBoolean(
          STORAGE_KEYS.IS_SNAPPING_ENABLED,
          true,
        ),
        snap_threshold_px: Math.max(
          0,
          Math.min(64, getStoredNumber(STORAGE_KEYS.SNAP_THRESHOLD_PX, 16)),
        ),
        pcb_group_view_mode: disablePcbGroups
          ? "all"
          : (getStoredString(
              STORAGE_KEYS.PCB_GROUP_VIEW_MODE,
              DEFAULT_PCB_GROUP_VIEW_MODE,
            ) as "all" | "named_only"),

        hovered_error_id: null,
        focused_error_id: null,
        ...initialState,

        selectLayer: (layer) => set({ selected_layer: layer }),
        setEditMode: (mode) =>
          set({
            in_edit_mode: mode !== "off",
            in_move_footprint_mode: mode === "move_footprint",
            is_moving_component: false,
          }),
        setIsShowingRatsNest: (is_showing) =>
          set({ is_showing_rats_nest: is_showing }),
        setIsMovingComponent: (is_moving) =>
          set({ is_moving_component: is_moving }),
        setIsMouseOverContainer: (is_focused) =>
          set({ is_mouse_over_container: is_focused }),
        setIsShowingMultipleTracesLength: (is_showing) =>
          set({ is_showing_multiple_traces_length: is_showing }),
        setIsShowingDifferentialPairPhaseSkew: (is_showing) =>
          set({ is_showing_differential_pair_phase_skew: is_showing }),
        setIsShowingAutorouting: (is_showing) =>
          set({ is_showing_autorouting: is_showing }),
        setIsShowingDrcErrors: (is_showing) =>
          set({ is_showing_drc_errors: is_showing }),
        setIsShowingDrcWarnings: (is_showing) =>
          set({ is_showing_drc_warnings: is_showing }),
        setIsShowingCopperPours: (is_showing) => {
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_COPPER_POURS, is_showing)
          set({ is_showing_copper_pours: is_showing })
        },
        setIsShowingCourtyards: (is_showing) => {
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_COURTYARDS, is_showing)
          set({ is_showing_courtyards: is_showing })
        },
        setIsShowingPcbGroups: (is_showing) => {
          if (disablePcbGroups) return
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_PCB_GROUPS, is_showing)
          set({ is_showing_pcb_groups: is_showing })
        },
        setIsShowingGroupAnchorOffsets: (is_showing) => {
          setStoredBoolean(
            STORAGE_KEYS.IS_SHOWING_GROUP_ANCHOR_OFFSETS,
            is_showing,
          )
          set({ is_showing_group_anchor_offsets: is_showing })
        },
        setIsShowingSolderMask: (is_showing) => {
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_SOLDER_MASK, is_showing)
          set({ is_showing_solder_mask: is_showing })
        },
        setIsShowingSilkscreen: (is_showing) => {
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_SILKSCREEN, is_showing)
          set({ is_showing_silkscreen: is_showing })
        },
        setIsShowingFabricationNotes: (is_showing) => {
          setStoredBoolean(
            STORAGE_KEYS.IS_SHOWING_FABRICATION_NOTES,
            is_showing,
          )
          set({ is_showing_fabrication_notes: is_showing })
        },
        setIsShowingPcbNotes: (is_showing) => {
          setStoredBoolean(STORAGE_KEYS.IS_SHOWING_PCB_NOTES, is_showing)
          set({ is_showing_pcb_notes: is_showing })
        },
        setIsSnappingEnabled: (enabled) => {
          setStoredBoolean(STORAGE_KEYS.IS_SNAPPING_ENABLED, enabled)
          set({ is_snapping_enabled: enabled })
        },
        setSnapThresholdPx: (thresholdPx) => {
          if (!Number.isFinite(thresholdPx)) return
          const value = Math.max(0, Math.min(64, thresholdPx))
          setStoredNumber(STORAGE_KEYS.SNAP_THRESHOLD_PX, value)
          set({ snap_threshold_px: value })
        },
        setPcbGroupViewMode: (mode) => {
          if (disablePcbGroups) return
          setStoredString(STORAGE_KEYS.PCB_GROUP_VIEW_MODE, mode)
          set({ pcb_group_view_mode: mode })
        },
        setHoveredErrorId: (errorId) => set({ hovered_error_id: errorId }),
        setFocusedErrorId: (errorId) => set({ focused_error_id: errorId }),
      }) as const,
  )

export const useGlobalStore = <T = State>(s?: (state: State) => T): T => {
  const store = useContext(StoreContext)

  return useZustandStore(store as any, s as any)
}
