import { useEffect, useMemo, useState, type JSX } from 'react'
import type { CharacterSnap, PoskyData } from '@shared/types'
import { inventoryHoldings, inventoryQuestIndex, type Marks } from '../../../../shared/quests/questInventory'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useHeldProgress } from '../posky/progressStore'
import { kept, type Kept } from '../../lib/kept'
import { useMetVersion } from '../../lib/useMetInLog'
import { fetchItemMarks } from '../../lib/itemMarks'
import { useModule } from '../../lib/useModule'
import sky from '../../data/eqlegends/posky.json'
import type { QuestTabData } from './questData'
import type { QuestTabProgress } from './questProgressSeam'
import type { QuestLinks } from './questPlaces'
import type { QuestTabState } from './useQuestTabState'
import { QuestInventoryBoard } from './QuestInventoryBoard'

// Expansions and new evidence in the log can change availability without changing the catalog.
const INDEX: Kept<ReturnType<typeof inventoryQuestIndex>> = { last: null }

function useInventoryHoldings() {
  const { sheet, ready } = useCharacterSheet()
  const [held] = useHeldProgress()
  const source = held?.inventorySource
  const sameFile = !!sheet && source?.path === sheet.path && source.loadedAt === sheet.loadedAt
  const at = sheet ? (sameFile ? source.generatedAt : undefined) ?? Date.parse(sheet.loadedAt) : undefined
  const snapshots = sameFile ? held?.inventoryStorages : undefined
  const holdings = useMemo(() => inventoryHoldings(sheet?.carry.rows ?? [], snapshots, at), [sheet, snapshots, at])
  return { holdings, ready, sameFile, at }
}

function useInventoryMarks(holdings: ReturnType<typeof inventoryHoldings>) {
  const [batch, setBatch] = useState<{ of: typeof holdings; marks: Record<string, Marks> }>()
  useEffect(() => {
    let active = true
    const names = [...new Set(holdings.map(h => h.base))]
    const load = async (): Promise<void> => {
      const entries: [string, Marks][] = []
      for (let i = 0; i < names.length && active; i += 200) {
        entries.push(...Object.entries(await fetchItemMarks(names.slice(i, i + 200))))
      }
      if (active) setBatch({ of: holdings, marks: Object.fromEntries(entries) })
    }
    void load()
    return () => { active = false }
  }, [holdings])
  return batch?.of === holdings ? batch.marks : undefined
}

export function QuestInventory({ data, prog, links, tab }: {
  data: QuestTabData; prog: QuestTabProgress; links: QuestLinks; tab: QuestTabState
}): JSX.Element {
  const { holdings, ready, sameFile, at } = useInventoryHoldings()
  const marks = useInventoryMarks(holdings)
  const level = useModule<CharacterSnap>('character')?.level?.level
  const version = useMetVersion()
  const index = kept(INDEX, [data, version], () => inventoryQuestIndex(data, (sky as PoskyData).quests))
  const [message, say] = useState('')
  const [busy, setBusy] = useState(false)
  async function refresh(): Promise<void> {
    setBusy(true)
    try {
      const result = await window.eq.reloadInventory()
      say(result.ok ? 'File reread. Check the export time.' : result.error ?? 'No export found for this character.')
    } catch { say('Could not read inventory. Run the command again in game.') }
    finally { setBusy(false) }
  }
  return <QuestInventoryBoard holdings={holdings} index={index} marks={marks ?? {}}
    progress={prog.progress} level={level} at={at} ready={!prog.loading && sameFile && !busy}
    loading={!ready || marks === undefined} state={tab.pageState} patch={tab.patchPageState}
    openItem={links.onOpenItem} openQuest={links.onOpenQuest}
    action={<><button disabled={busy} onClick={() => void refresh()}>{busy ? 'Reading…' : 'Reload export'}</button>
      <small role="status">{message}</small></>} />
}
