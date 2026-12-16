// quests/QuestsView.tsx — THE QUESTS TAB (plans/2026-12-01-quests.md, Q1): the list, a quest's
// page and the plan, with the tab's own Back / Forward between pages (Alt+Left / Alt+Right), the
// side panel for an item, an NPC or a zone (it comes back with a Back from another tab:
// useQuestPanel.ts), and the app's full item card.
//
// PROGRESS COMES THROUGH ONE SEAM (questProgressSeam.ts); everything below takes it as props.
// THE GRAPH IS BUILT HERE (questGraphHooks.ts), once per page, so the page and the node panel agree.

import { type JSX, useCallback, useEffect, useRef, useState } from 'react'
import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { NavBack } from '../../appRouting'
import { useBackTarget, useForwardTarget } from '../../appBack'
import { ItemDrillDown } from '../mobs/MobDropRow'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { QuestInventory } from './QuestInventory'
import { QuestBrowse } from './QuestBrowse'
import { QuestNavRow } from './QuestNavRow'
import { QuestPage } from './QuestPage'
import { QuestPlanPage } from './QuestPlanPage'
import { QuestSidePanel, type QuestPanelTarget } from './QuestSidePanel'
import { useQuestData, type QuestTabData } from './questData'
import { useRouteGraph, type RouteGraph } from './questGraphHooks'
import { BROWSE, type QuestSnapshot } from './questHistory'
import type { QuestLinks } from './questPlaces'
import { useQuestTabProgress, type QuestTabProgress } from './questProgressSeam'
import { useQuestSidePanel } from './useQuestPanel'
import { takeQuestStep } from './questStepPark'
import { QuestContextProviders, useQuestLinks, useQuestPageContexts, type QuestDoors } from './questContexts'
import { useQuestTabState, type QuestTabState } from './useQuestTabState'
import { useQuestEvidenceServed } from './useQuestEvidence'
import { LogStillReadingNote } from '../../components/LogReadInline'

export interface QuestsViewProps extends QuestDoors {
  /** the app's Back contract: set when another tab's link opened a quest here */
  nav?: NavBack
  /** a quest page another tab asked for (`appRouting.openQuestPage`) */
  focusPage?: string | null
  focusNonce?: number
  onFocusConsumed?: () => void
  onOpenLoot?: (item: string) => void
}

/** The classes the app believes this character runs, for "My classes". */
function useMyClasses(): readonly ClassAbbr[] {
  return useCurrentClasses()
}

/** A link from another tab: open that quest on a fresh trail (Back leaves for that tab), then retire the ask. */
function useArrival(props: QuestsViewProps, arrive: QuestTabState['arrive']): void {
  const { focusPage, focusNonce, onFocusConsumed } = props
  useEffect(() => {
    if (focusPage === undefined || focusPage === null || focusPage === '') return
    arrive({ kind: 'quest', page: focusPage })
    onFocusConsumed?.()
  }, [focusPage, focusNonce, arrive, onFocusConsumed])
}

/** A step another tab asked for (a step on the World map, `questStepPark.ts`): the plan on a fresh trail,
 *  then that step's panel once the plan is the route (after the panel's own route-change close). */
function useStepArrival(arrive: QuestTabState['arrive'], route: QuestTabState['nav']['route'], setPanel: (t: QuestPanelTarget | null) => void): void {
  const want = useRef<string | null>(null)
  useEffect(() => {
    const key = takeQuestStep()
    if (key === null) return
    want.current = key
    arrive({ kind: 'plan' })
  }, [arrive])
  useEffect(() => {
    if (want.current === null || route.kind !== 'plan') return
    setPanel({ kind: 'node', name: want.current })
    want.current = null
  }, [route, setPanel])
}

/** The mouse's Back and Forward buttons, and Alt+Left / Alt+Right (app-wide, appBack.tsx), walk the
 *  tab's own trail first, then the app's history. */
function useQuestKeys(tab: QuestTabState, originBack: () => boolean, appForward: () => boolean): void {
  const { back, forward, go } = tab
  const onList = tab.nav.route.kind === 'browse'
  useBackTarget(() => {
    if (back() || originBack()) return true
    if (onList) return false
    go(BROWSE)
    return true
  })
  useForwardTarget(() => forward() || appForward())
}

function Loading({ error }: { error?: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', color: 'text.secondary', py: 4 }} data-testid="quests-loading">
      {error === undefined && <CircularProgress size={18} />}
      <Typography variant="body2">{error ?? 'Loading quest data…'}</Typography>
    </Stack>
  )
}

interface BodyProps {
  data: QuestTabData
  tab: QuestTabState
  prog: QuestTabProgress
  links: QuestLinks
  myClasses: readonly ClassAbbr[]
  rg: RouteGraph | null
  onOpenNode: (key: string) => void
}

/** What the route puts on screen below the nav row. */
function RouteBody({ data, tab, prog, links, myClasses, rg, onOpenNode }: BodyProps): JSX.Element {
  const route = tab.nav.route
  const openPlan = (): void => tab.go({ kind: 'plan' })
  if (route.kind === 'inventory') return <QuestInventory data={data} prog={prog} links={links} tab={tab} />
  if (route.kind === 'plan') {
    return (
      <QuestPlanPage
        data={data}
        progress={prog.progress}
        evidence={prog.evidence}
        links={links}
        actions={prog}
        pageState={tab.pageState}
        onPageState={tab.patchPageState}
        routeGraph={rg}
        onOpenNode={onOpenNode}
        setTick={prog.setTick}
        onAddQuests={() => tab.go(BROWSE)}
      />
    )
  }
  if (route.kind === 'quest') {
    const quest = data.byPage.get(route.page)
    if (quest === undefined) {
      return (
        <Typography variant="body2" sx={{ color: 'text.secondary', py: 3 }} data-testid="quests-missing">
          &quot;{route.page}&quot; is not in the app&apos;s quest data any more. Pick another quest from the list.
        </Typography>
      )
    }
    return (
      <QuestPage
        quest={quest}
        data={data}
        progress={prog.progress}
        evidence={prog.evidence}
        links={links}
        actions={prog}
        pageState={tab.pageState}
        onPageState={tab.patchPageState}
        onOpenNode={onOpenNode}
        setTick={prog.setTick}
        {...(rg === null ? {} : { graph: rg.graph })}
      />
    )
  }
  return (
    <QuestBrowse
      data={data}
      filters={tab.filters}
      onFilters={tab.setFilters}
      limit={tab.limit}
      onLimit={tab.setLimit}
      pins={prog.progress.pins}
      plan={prog.progress.plan}
      planBusy={prog.loading}
      onTogglePlan={(page, planned) => {
        // explicit operations, and none while progress is unknown (the quest page's button waits too)
        if (prog.loading) return
        if (planned) prog.removeFromPlan(page)
        else prog.addToPlan(page)
      }}
      planCount={prog.progress.plan.length}
      myClasses={myClasses}
      onOpenQuest={links.onOpenQuest}
      onTogglePin={(page) => {
        // a toggle while progress is unknown could invert: wait for main's answer
        if (!prog.loading) prog.togglePin(page)
      }}
      onOpenPlan={openPlan}
    />
  )
}

export default function QuestsView(props: QuestsViewProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null)
  const data = useQuestData()
  const tab = useQuestTabState(rootRef, !data.loading)
  const prog = useQuestTabProgress(data)
  const evidenceServed = useQuestEvidenceServed()
  const myClasses = useMyClasses()
  const [panel, setPanel] = useQuestSidePanel(tab.nav.route, tab.pageState, tab.patchPageState)
  const [fullItem, setFullItem] = useState<string | null>(null)
  const { go } = tab
  // another quest opens in this tab and joins its Back / Forward
  const openQuest = useCallback((page: string) => go({ kind: 'quest', page }), [go])
  const links = useQuestLinks(props, openQuest, setPanel)
  const appNav = props.nav
  // The tab it returns to comes back as it was left: the history entry carries it (lib/viewHistory.ts).
  const originBack = useCallback((): boolean => (appNav?.origin ?? null) !== null && appNav?.back() === true, [appNav])
  const appForward = useCallback((): boolean => appNav?.forward() === true, [appNav])
  useArrival(props, tab.arrive)
  useStepArrival(tab.arrive, tab.nav.route, setPanel)
  useQuestKeys(tab, originBack, appForward)
  const closePanel = useCallback(() => setPanel(null), [setPanel])
  const rg = useRouteGraph(tab.nav.route, data, prog, tab.pageState)
  const openNode = useCallback((key: string) => setPanel({ kind: 'node', name: key }), [setPanel])
  // The item card belongs to the page it was opened on (the panel too: useQuestPanel.ts).
  const route = tab.nav.route
  useEffect(() => {
    setFullItem(null)
  }, [route])
  const nameOf = (s: QuestSnapshot): string => (s.route.kind === 'quest' ? (data.byPage.get(s.route.page)?.name ?? s.route.page) : s.route.kind === 'plan' ? 'Plan' : s.route.kind === 'inventory' ? 'Quest items' : 'Quests')
  const ctx = useQuestPageContexts({ data, prog, rg, panel, pageState: tab.pageState, patchPageState: tab.patchPageState, evidenceServed })
  const nodeCtx = ctx.nodeCtx
  return (
    <QuestContextProviders ctx={ctx}>
      <Box ref={rootRef} data-testid="quests-view" sx={{ pb: 4 }}>
        {(route.kind === 'inventory' || route.kind === 'browse') && (
          <div className="qi-tabs" role="group" aria-label="Quest views">
            <button aria-pressed={route.kind === 'browse'} onClick={() => tab.go(BROWSE)}>Browse quests</button>
            <button data-testid="quests-open-inventory" aria-pressed={route.kind === 'inventory'}
              onClick={() => tab.go({ kind: 'inventory' })}>Quest items</button>
          </div>
        )}
        <QuestNavRow
          nav={tab.nav}
          nameOf={nameOf}
          planCount={prog.progress.plan.length}
          originLabel={appNav?.origin?.label}
          onOrigin={appNav?.origin == null ? undefined : () => void originBack()}
          onList={() => tab.go(BROWSE)}
          onBack={() => void tab.back()}
          onForward={() => void tab.forward()}
          onOpenPlan={() => tab.go({ kind: 'plan' })}
        />
        {/* the log's ticks are still coming: unticked steps are not final (owner, 2026-12-05) */}
        <LogStillReadingNote served={evidenceServed} />
        {data.loading || data.error !== undefined ? <Loading error={data.error} /> : <RouteBody data={data} tab={tab} prog={prog} links={links} myClasses={myClasses} rg={rg} onOpenNode={openNode} />}
        {panel !== null && <QuestSidePanel target={panel} data={data} links={links} onClose={closePanel} onFullItem={setFullItem} {...(nodeCtx === undefined ? {} : { nodeCtx })} />}
        {fullItem !== null && <ItemDrillDown item={fullItem} onClose={() => setFullItem(null)} onOpenLoot={props.onOpenLoot} />}
      </Box>
    </QuestContextProviders>
  )
}
