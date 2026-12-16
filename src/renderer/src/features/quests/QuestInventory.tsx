import { useEffect, useMemo, useState, type JSX } from 'react'
import type { CharacterSnap, PoskyData } from '@shared/types'
import { inventoryHoldings, inventoryQuestIndex, type Marks } from '../../../../shared/quests/questInventory'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useHeldProgress } from '../posky/progressStore'
import { useMetVersion } from '../../lib/useMetInLog'
import { fetchItemMarks } from '../../lib/itemMarks'
import { useModule } from '../../lib/useModule'
import sky from '../../data/eqlegends/posky.json'
import type { QuestTabData } from './questData'
import type { QuestTabProgress } from './questProgressSeam'
import type { QuestLinks } from './questPlaces'
import type { QuestTabState } from './useQuestTabState'
import { QuestInventoryBoard } from './QuestInventoryBoard'

export function QuestInventory({ data, prog, links, tab }: {
  data: QuestTabData; prog: QuestTabProgress; links: QuestLinks; tab: QuestTabState
}): JSX.Element {
  const { sheet, ready } = useCharacterSheet()
  const [held] = useHeldProgress()
  const level = useModule<CharacterSnap>('character')?.level?.level
  const version = useMetVersion()
  const index = useMemo(() => inventoryQuestIndex(data, (sky as PoskyData).quests), [data, version])
  const source = held?.inventorySource
  const sameFile = !!sheet && source?.path === sheet.path && source.loadedAt === sheet.loadedAt
  const at = sheet ? (sameFile ? source.generatedAt : undefined) ?? Date.parse(sheet.loadedAt) : undefined
  const snapshots = sameFile ? held?.inventoryStorages : undefined
  const holdings = useMemo(() => inventoryHoldings(sheet?.carry.rows ?? [], snapshots, at), [sheet, snapshots, at])
  const [batch, setBatch] = useState<{ of: typeof holdings; marks: Record<string, Marks> }>()
  const [message, say] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    const names = [...new Set(holdings.map(h => h.base))]
    const load = async (): Promise<void> => {
      const marks: Record<string, Marks> = Object.create(null)
      for (let i = 0; i < names.length && active; i += 200) {
        Object.assign(marks, await fetchItemMarks(names.slice(i, i + 200)))
      }
      if (active) setBatch({ of: holdings, marks })
    }
    void load()
    return () => { active = false }
  }, [holdings])
  async function refresh(): Promise<void> {
    setBusy(true)
    try {
      const result = await window.eq.reloadInventory()
      say(result.ok ? 'File reread. Check the export time.' : result.error ?? 'No export found for this character.')
    } catch { say('Could not read inventory. Run the command again in game.') }
    finally { setBusy(false) }
  }
  return <QuestInventoryBoard holdings={holdings} index={index} marks={batch?.of === holdings ? batch.marks : {}}
    progress={prog.progress} level={level} at={at} ready={!prog.loading && sameFile && !busy}
    loading={!ready || batch?.of !== holdings} state={tab.pageState} patch={tab.patchPageState}
    openItem={links.onOpenItem} openQuest={links.onOpenQuest}
    action={<><button disabled={busy} onClick={() => void refresh()}>{busy ? 'Reading…' : 'Reload export'}</button>
      <small role="status">{message}</small></>} />
}
