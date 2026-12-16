import { type JSX, useEffect, useRef, useState } from 'react'
import { Box, Chip, ListSubheader, Menu, MenuItem, Select, Typography } from '@mui/material'
import CircleIcon from '@mui/icons-material/Circle'
import MinimizeIcon from '@mui/icons-material/Remove'
import CropSquareIcon from '@mui/icons-material/CropSquare'
import FilterNoneIcon from '@mui/icons-material/FilterNone'
import CloseIcon from '@mui/icons-material/Close'
import PictureInPictureAltIcon from '@mui/icons-material/PictureInPictureAlt'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import type { CharacterRef, OverlayKind } from '@shared/types'
import { OVERLAY_KINDS } from '@shared/types'
import { shownCharacterName } from '@shared/characterAliases'
// The on/off rows under their group headers and the action rows below them, shared with
// Preferences and the sidebar's Overlays page (owner, 2026-11-28).
import { overlayActionItems, overlayToggleItems, useCloseToTrayMirror } from './OverlayToggleList'
import { OverlayResetDialog, useOverlayReset } from './OverlayResetDialog'
import PerfChip from './PerfChip'
import LootSendChip from './LootSendChip'
import ExportsMenu from './ExportsMenu'
import { isDragSurfaceDoubleClick } from './titleBarDrag'
import NavRailToggle from './NavRailToggle'
import { formatAge } from '../lib/formatDate'

/**
 * Frameless window title bar (Task #23). Replaces BOTH the OS chrome and the old
 * in-app AppBar/Toolbar. It is the app's single top bar:
 *   [menu collapse] [brand]  ······(drag)······  [live dot] [character selector]  | min max close
 *
 * The whole bar is a drag region (`-webkit-app-region: drag`) so the user can move
 * the window; every interactive child (the selector, the window buttons) opts back
 * out with `no-drag`. Double-clicking the empty drag region toggles maximize — on
 * Windows the OS gives us that natively for `drag` regions, but we also wire an
 * explicit handler so behavior is deterministic across platforms and covers the
 * brand text.
 */

const BAR_HEIGHT = 40 // px — compact, matches the old `Toolbar variant="dense"`.

// A single Discord/VS-Code-style caption button: 46px-wide hover target, icon
// centered, subtle hover fill; the close button hovers red.
function CaptionButton({
  onClick,
  label,
  danger,
  children
}: {
  onClick: () => void
  label: string
  danger?: boolean
  children: React.ReactNode
}): JSX.Element {
  return (
    <Box
      component="button"
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      sx={{
        WebkitAppRegion: 'no-drag',
        width: 46,
        height: BAR_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 0,
        border: 'none',
        background: 'transparent',
        color: 'text.secondary',
        cursor: 'pointer',
        outline: 'none',
        transition: 'background-color 120ms, color 120ms',
        '& svg': { fontSize: 18 },
        '&:hover': {
          backgroundColor: danger ? 'error.main' : 'rgba(255,255,255,0.08)',
          color: danger ? '#fff' : 'text.primary'
        }
      }}
    >
      {children}
    </Box>
  )
}

/**
 * Floating DPS overlay menu (Task #52; two kinds in Task #54). A compact menu toggles the
 * overlay windows independently; the button is active-tinted when ANY is open so the user
 * knows an overlay is live even off-screen / behind the game. The menu anchor is local
 * state — nothing outside this button cares whether the menu is showing.
 */
function OverlayMenu({ overlayState }: { overlayState: Record<OverlayKind, boolean> }): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const anyOverlayOpen = Object.values(overlayState).some(Boolean)
  const [tray, setTray] = useCloseToTrayMirror()
  const reset = useOverlayReset(() => {
    setAnchor(null)
  })

  const toggle = (kind: OverlayKind): void => {
    void window.eq.toggleOverlay(kind)
  }

  return (
    <Box data-no-drag sx={{ WebkitAppRegion: 'no-drag', display: 'flex', alignItems: 'center' }}>
      {/* NO POPPER (JOS-143). This is a dropdown TRIGGER — `aria-haspopup`, a caret, and a Menu
          anchored on it — and the tooltip's default placement is `bottom`, i.e. the exact
          rectangle the Menu opens into. A MUI tooltip takes pointer events, so the hover that
          preceded the click laid the explanation over the list being aimed at. The words are a
          native `title` now, beside the `aria-label` that was already carrying the name. */}
      <Box
        component="button"
        type="button"
        ref={btnRef}
        aria-label="Floating DPS overlays"
        title="Floating DPS overlays"
        aria-haspopup="true"
        aria-expanded={anchor != null}
        onClick={() => setAnchor(btnRef.current)}
        sx={{
          WebkitAppRegion: 'no-drag',
          display: 'flex',
          alignItems: 'center',
          gap: 0.25,
          height: 26,
          px: 1,
          borderRadius: 1,
          border: '1px solid',
          borderColor: anyOverlayOpen ? 'primary.main' : 'divider',
          bgcolor: anyOverlayOpen ? 'rgba(217,178,95,0.14)' : 'transparent',
          color: anyOverlayOpen ? 'primary.main' : 'text.secondary',
          cursor: 'pointer',
          outline: 'none',
          transition: 'background-color 120ms, color 120ms, border-color 120ms',
          '& svg': { fontSize: 16 },
          '&:hover': { bgcolor: 'rgba(255,255,255,0.08)', color: 'text.primary' }
        }}
      >
        <PictureInPictureAltIcon />
        <Typography variant="caption" sx={{ fontWeight: 600 }}>
          Overlay
        </Typography>
        <ArrowDropDownIcon />
      </Box>
      <Menu
        anchorEl={anchor}
        open={anchor != null}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {overlayToggleItems({ overlayState, onToggle: toggle, reset, testid: 'overlay-menu' })}
        {overlayActionItems({ tray, setTray, reset, testid: 'overlay-menu' })}
      </Menu>
      <OverlayResetDialog reset={reset} />
    </Box>
  )
}

/** The character picker (or a "no log" chip when nothing was discovered). */
function CharacterPicker({
  character,
  characters,
  onSelectCharacter,
  onOpen
}: {
  character: CharacterRef | null
  characters: CharacterRef[]
  onSelectCharacter: (logPath: string) => void
  onOpen?: () => void
}): JSX.Element {
  return (
    <Box data-no-drag sx={{ WebkitAppRegion: 'no-drag', display: 'flex', alignItems: 'center', pr: 1 }}>
      {characters.length > 0 ? (
        <Select
          size="small"
          variant="standard"
          disableUnderline
          value={character?.logPath ?? ''}
          onChange={(e) => onSelectCharacter(e.target.value)}
          onOpen={onOpen}
          sx={{ minWidth: 200, fontSize: 14 }}
          renderValue={(v) => {
            const c = characters.find((x) => x.logPath === v)
            return c ? `${shownCharacterName(c)} · ${c.server}` : 'Select character'
          }}
        >
          <ListSubheader>Characters - most recently played</ListSubheader>
          {characters.map((c) => (
            <MenuItem key={c.logPath} value={c.logPath}>
              <Box>
                <Typography variant="body2">
                  {shownCharacterName(c)} · {c.server}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  last played {formatAge(c.lastPlayed)}
                </Typography>
              </Box>
            </MenuItem>
          ))}
        </Select>
      ) : (
        <Chip size="small" color="warning" label="No log detected" variant="outlined" />
      )}
    </Box>
  )
}

/** Minimize / maximize / close, far right. */
function WindowControls({ maximized }: { maximized: boolean }): JSX.Element {
  return (
    <Box data-no-drag sx={{ WebkitAppRegion: 'no-drag', display: 'flex', alignItems: 'stretch' }}>
      <CaptionButton label="Minimize" onClick={() => window.eq.minimizeWindow()}>
        <MinimizeIcon />
      </CaptionButton>
      <CaptionButton label={maximized ? 'Restore' : 'Maximize'} onClick={() => window.eq.toggleMaximizeWindow()}>
        {maximized ? <FilterNoneIcon sx={{ transform: 'scaleX(-1)' }} /> : <CropSquareIcon />}
      </CaptionButton>
      <CaptionButton label="Close" danger onClick={() => window.eq.closeWindow()}>
        <CloseIcon />
      </CaptionButton>
    </Box>
  )
}

export interface TitleBarProps {
  live: boolean
  character: CharacterRef | null
  characters: CharacterRef[]
  onSelectCharacter: (logPath: string) => void
  /** The picker opened: re-list the logs, so one created while the app runs is offered (2026-10-19). */
  onOpenPicker?: () => void
  /** The loot-to-the-wiki item was clicked: open its Preferences section. */
  onOpenLootPrefs: () => void
  /** The Exports menu's "Add as in-game buttons": open the Macros tab. */
  onOpenMacros?: () => void
}

export default function TitleBar({
  live,
  character,
  characters,
  onSelectCharacter,
  onOpenPicker,
  onOpenLootPrefs,
  onOpenMacros
}: TitleBarProps): JSX.Element {
  const [maximized, setMaximized] = useState(false)
  // Per-kind overlay open-state (Task #52; kinds in Task #54/#59): reflected on the compact
  // Overlay menu, kept in sync with pushes so it updates if an overlay closes itself. Seeded
  // from OVERLAY_KINDS so adding a kind needs no edit here.
  const [overlayState, setOverlayState] = useState<Record<OverlayKind, boolean>>(
    () => Object.fromEntries(OVERLAY_KINDS.map((k) => [k, false])) as Record<OverlayKind, boolean>
  )

  useEffect(() => window.eq.onWindowMaximized(setMaximized), [])
  useEffect(() => {
    void window.eq.getOverlayState().then(setOverlayState)
    return window.eq.onOverlayState(({ kind, open }) =>
      setOverlayState((s) => ({ ...s, [kind]: open }))
    )
  }, [])

  // Double-click on the drag region toggles maximize (native-ish behavior). WHICH clicks count is
  // `isDragSurfaceDoubleClick` — read its header before touching this. The short version (JOS-204):
  // this handler sees REACT-tree events, so every portal rendered from this bar (the overlay Menu,
  // the character Select's dropdown, any Popover/Tooltip/Dialog) bubbles into it while sitting
  // under <body> in the DOM, where the old `closest('[data-no-drag]')` guard could never see it.
  // Rapidly checking and unchecking an overlay maximized the window as a result.
  const onDoubleClick = (e: React.MouseEvent): void => {
    if (!isDragSurfaceDoubleClick(e.currentTarget, e.target as Element)) return
    window.eq.toggleMaximizeWindow()
  }

  return (
    <Box
      // The e2e spec asks this element whether the open menu is inside it. That question IS the
      // defect above, so the handle it needs is part of the fix.
      data-testid="title-bar"
      onDoubleClick={onDoubleClick}
      sx={{
        WebkitAppRegion: 'drag',
        flexShrink: 0,
        height: BAR_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        pl: 2,
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        userSelect: 'none'
      }}
    >
      {/* The sidebar's collapse button (owner, 2026-12-02), over the rail's icons in both modes. */}
      <NavRailToggle />

      <Typography variant="subtitle2" sx={{ color: 'primary.main', fontWeight: 700, whiteSpace: 'nowrap' }}>
        EQ Companion Quest Edition
      </Typography>

      {/* Drag spacer between brand and the right-hand controls. */}
      <Box sx={{ flexGrow: 1 }} />

      {/* The live dot. It means exactly "a module's cursor has arrived since the last rebuild, and
          the log-read status is ok" (lib/useLiveDot.ts) — see JOS-432's characterization, which is
          why it can be dark on a perfectly healthy app whose log is simply quiet. The testid is how
          `log-switch-nudge.e2e.mts` asserts that a switch taken from the nudge really did light it
          on the new character's next line. */}
      {live && <CircleIcon data-testid="live-dot" sx={{ fontSize: 12, color: 'success.main' }} />}

      {/* The performance HUD (docs/plans/perf-profiling.md P3). Renders NOTHING at all unless
          the user turned it on in Preferences → Performance — no placeholder, no reserved slot,
          and no cost: main creates no timer and pushes no sample while it is off. */}
      <PerfChip />

      {/* Sending loot to the wiki (requirements/drop-db-submit.md, 2026-11-28): nothing unless the
          player turned it on in Preferences → Loot to the wiki and loot is being sent. */}
      <LootSendChip onOpen={onOpenLootPrefs} />

      {/* The /outputfile commands the app reads, with a dot when the inventory export is stale (owner, 2026-12-06:
          "maybe a button to some sort of 'extraction commands' up top?"). */}
      <ExportsMenu onOpenMacros={onOpenMacros} />

      <OverlayMenu overlayState={overlayState} />

      {/* Interactive controls opt out of the drag region. */}
      <CharacterPicker
        character={character}
        characters={characters}
        onSelectCharacter={onSelectCharacter}
        onOpen={onOpenPicker}
      />

      <WindowControls maximized={maximized} />
    </Box>
  )
}
