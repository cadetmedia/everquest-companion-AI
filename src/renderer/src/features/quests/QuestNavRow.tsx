// quests/QuestNavRow.tsx — the row above a quest page or the plan: "← Quests" (the list, search
// and filters kept), "← Back to A" / "Forward to B →" (Alt+Left / Alt+Right), the plan door, and
// "Back to <tab>" when another tab's link brought the player here.

import type { JSX } from 'react'
import { Button, Stack } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import type { QuestNav, QuestSnapshot } from './questHistory'

export interface QuestNavRowProps {
  nav: QuestNav
  /** the display name of a page in the trail */
  nameOf: (s: QuestSnapshot) => string
  planCount: number
  /** the tab a deep link came from, when one did */
  originLabel?: string
  onOrigin?: () => void
  onList: () => void
  onBack: () => void
  onForward: () => void
  onOpenPlan: () => void
}

const PILL = { borderRadius: 4, textTransform: 'none', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block' } as const

/** On the list the row is only the way back to another tab, when a link came from one. */
export function QuestNavRow(p: QuestNavRowProps): JSX.Element | null {
  const prev = p.nav.back[p.nav.back.length - 1]
  const next = p.nav.fwd[p.nav.fwd.length - 1]
  const origin = p.originLabel !== undefined && p.onOrigin !== undefined
  const onList = p.nav.route.kind === 'browse' || p.nav.route.kind === 'inventory' && !prev && !next
  if (onList && !origin) return null
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 1 }} data-testid="quests-nav">
      {origin && (
        <Button size="small" startIcon={<ArrowBackIcon />} onClick={p.onOrigin} data-testid="quests-origin-back">
          Back to {p.originLabel}
        </Button>
      )}
      {!onList && <Button size="small" color="secondary" onClick={p.onList} data-testid="quests-to-list" sx={{ textTransform: 'none' }}>
        ← Quests
      </Button>}
      {prev !== undefined && (
        <Button size="small" variant="outlined" color="inherit" onClick={p.onBack} title="Alt+Left" data-testid="quests-hist-back" sx={PILL}>
          ← Back to {p.nameOf(prev)}
        </Button>
      )}
      {next !== undefined && (
        <Button size="small" variant="outlined" color="inherit" onClick={p.onForward} title="Alt+Right" data-testid="quests-hist-forward" sx={PILL}>
          Forward to {p.nameOf(next)} →
        </Button>
      )}
      {p.nav.route.kind === 'quest' && p.planCount > 0 && (
        <Button size="small" variant="outlined" onClick={p.onOpenPlan} data-testid="quests-nav-plan" sx={PILL}>
          Plan ({p.planCount}) →
        </Button>
      )}
    </Stack>
  )
}
