import { useMemo, useState, type JSX } from 'react'
import type { AppRouting } from '../../appRouting'
import { LogStillReadingNote } from '../../components/LogReadInline'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { useQuestData } from '../quests/questData'
import { useQuestTabProgress } from '../quests/questProgressSeam'
import { useQuestEvidenceServed } from '../quests/useQuestEvidence'
import { QuestContextProviders, useQuestLinks, useQuestPageContexts } from '../quests/questContexts'
import { QuestSidePanel, type QuestPanelTarget } from '../quests/QuestSidePanel'
import { QuestStartOver } from '../quests/QuestStartOver'
import { QuestViewOnWiki } from '../quests/questUi'
import { ItemDrillDown } from '../mobs/MobDropRow'
import { questHeldWords, questDay } from '../quests/questHeldUi'
import { useCountSource, setCountSource } from '../posky/useCountSource'
import { COUNT_SOURCE_OPTIONS } from '../inventory/countSource'
import { questExportLine } from '../../../../shared/quests/questHeld'
import { EPICS } from '../../../../shared/quests/epicRoutes'
import { epicReader } from '../../../../shared/quests/epicTracker'
import { EpicBoard } from './EpicBoard'

export default function EpicsView({ routing }: { routing: AppRouting }): JSX.Element {
  const data = useQuestData()
  const prog = useQuestTabProgress(data)
  const served = useQuestEvidenceServed()
  const mine = useCurrentClasses()
  const source = useCountSource()
  const read = useMemo(() => epicReader(), [])
  const [panel, setPanel] = useState<QuestPanelTarget | null>(null)
  const [item, setItem] = useState<string | null>(null)
  const links = useQuestLinks({
    onOpenMob: routing.openMob, onOpenMapZone: routing.openMapZone, onOpenMapAt: routing.openMapAt,
    onOpenWorldMap: routing.openWorldMap, onOpenTradeskills: routing.openTradeskills
  }, routing.openQuestPage, setPanel)
  const [pageState, setPageState] = useState<Record<string, unknown>>({})
  const ctx = useQuestPageContexts({
    data, prog, rg: null, panel, pageState, evidenceServed: served,
    patchPageState: patch => setPageState(prev => ({ ...prev, ...patch }))
  })
  if (data.error) return <p role="alert">{data.error}</p>
  if (data.loading) return <p role="status">Loading epic quests…</p>
  const epics = read(data, prog.progress, prog.evidence)
  return <QuestContextProviders ctx={ctx}>
    <div className="ep-wrap" style={{ marginRight: ctx.panelView.room }}>
      <LogStillReadingNote served={served} />
      {prog.loading && <p role="status">Waiting for character progress. Manual checks are disabled.</p>}
      {epics.length !== EPICS.length && <p role="alert">Missing quest data for {EPICS.filter(([code]) => !epics.some(e => e.code === code)).map(e => e[1]).join(', ')}.</p>}
      <div className="ep-source"><label>Count items from <select value={source} onChange={ev => {
        const choice = COUNT_SOURCE_OPTIONS.find(o => o.value === ev.target.value)
        if (choice) setCountSource(choice.value)
      }}>{COUNT_SOURCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        <span>{questExportLine(prog.evidence.inventory, questDay)} Shared with Plane of Sky.</span>
      </div>
      <EpicBoard epics={epics} mine={mine} progress={prog.progress} loading={prog.loading} served={served}
        setTick={prog.setTick} pin={prog.togglePin} guide={routing.openQuestPage} mob={links.onOpenNpc}
        zone={links.onOpenZone} item={links.onOpenItem} held={(name, count) => questHeldWords(name, count, prog.evidence).caption}
        tools={e => {
          const planned = prog.progress.plan.includes(e.page)
          return <>
            <button disabled={prog.loading} onClick={() => planned ? prog.removeFromPlan(e.page) : prog.addToPlan(e.page)}>{planned ? 'Remove from plan' : 'Add to plan'}</button>
            <QuestStartOver name={e.page} disabled={prog.loading} compact onConfirm={() => prog.startOver(e.page)} />
            <QuestViewOnWiki page={e.page} testId="epic-wiki" />
          </>
        }} />
      <footer>Adapted from EverQuest Legends Wiki contributors · CC BY-SA 4.0 · Routes reviewed December 15, 2026. Check uncertain steps in the class guide. Optional steps are excluded from totals.</footer>
    </div>
    {panel && <QuestSidePanel target={panel} data={data} links={links} onClose={() => setPanel(null)} onFullItem={setItem} />}
    {item && <ItemDrillDown item={item} onClose={() => setItem(null)} onOpenLoot={routing.openLoot} />}
  </QuestContextProviders>
}
