// Join the character sheet's physical rows to the same quest and item facts as Quests and Loot.
// A previous bank snapshot is a lead, never an extra confirmed copy or a reason to discard one.
import type { CarryRow } from '../carryAll'
import { laneLabel } from '../carryAll'
import type { ItemMarks } from '../itemKnowledge'
import { itemBaseName } from '../itemStats'
import { renameItemName } from '../itemRenames'
import { carriedStorages, HELD_STORAGE_LABEL, type StorageSnapshots } from '../outputs/storageSnapshots'
import { eraFromTag, eraRank, currentEra, type Era } from '../planner/era'
import { questOutOfEra } from '../questEra'
import type { PoskyQuest, QuestEntry } from '../types'
import { questCountKey } from './questEvidence'
import { EPICS } from './epicRoutes'
import { questItemGameSpelling } from './questItemSpelling'
import type { QuestDetailIndex, QuestItemIndex, QuestNpcIndex, QuestProgressState } from './types'

export const FRESH_MS = 24 * 60 * 60 * 1000
export const tiers = ['Epic', 'High', 'Useful', 'Review', 'Cleanup'] as const
export type Tier = typeof tiers[number]
export type Marks = Pick<ItemMarks, 'quest' | 'quests' | 'lore' | 'noTrade' | 'recipes' | 'equipment' | 'questFlag'>
export type Location = { place: string; slot: string; count: number; older?: number }
export type Holding = { name: string; base: string; locations: Location[] }
export type Link = {
  title: string; via?: string; page?: string; level?: number; zone?: string; era?: string; later?: boolean
  epic?: boolean; sky?: boolean; raid?: boolean; reward?: boolean; repeat?: boolean; uncertain?: boolean
}
export interface Ranked extends Holding {
  uses: Link[]
  tier: Tier
  reason: string
  advice: string
  count: number
  flagged: boolean
  known: boolean
}
type Data = { quests: readonly QuestEntry[]; details: QuestDetailIndex; items: QuestItemIndex; npcs: QuestNpcIndex }
type Index = { byItem: Map<string, Map<string, Link>>; byName: Map<string, Link>; flagged: Set<string> }

const baseOf = (name: string) => renameItemName(itemBaseName(name.trim().replace(/\*$/, '').replace(/ \(Exaltation\)$/i, '')))
const key = (name: string) => questCountKey(baseOf(name))
const fold = (name: string) => name.trim().replace(/_/g, ' ').toLowerCase()
const hoard = "Dragon’s Hoard"

function placeOf(r: CarryRow): string {
  if (/^(?:dragon['’]?s?\s*)?hoard\b/i.test(r.location)) return hoard
  if (/^shared\s*bank/i.test(r.location)) return 'Shared Bank'
  return ({ bags: 'Bags', worn: 'Worn', bank: 'Bank', depot: 'Tradeskill Depot', keyring: 'Key ring' } as Record<string,string>)[r.lane] ?? laneLabel(r.lane)
}

export function inventoryHoldings(rows: readonly CarryRow[], snapshots?: StorageSnapshots, at?: number): Holding[] {
  const held = new Map<string, Holding>()
  const places = new Set<string>()
  function add(name: string, location: Location): void {
    // Keep different +N variants distinct. The database lookup uses their common base.
    const id = fold(name)
    const h = held.get(id) ?? { name, base: baseOf(name), locations: [] as Location[] }
    h.locations.push(location)
    held.set(id, h)
  }
  for (const r of rows) {
    const place = placeOf(r)
    places.add(place)
    add(r.name, { place, slot: r.location, count: r.count })
  }
  for (const { storage, at: older } of carriedStorages(snapshots, at)) {
    if (storage === 'carried' || storage === 'keyring') continue
    const place = storage === 'hoard' ? hoard : HELD_STORAGE_LABEL[storage]
    if (places.has(place)) continue
    for (const [name, count] of Object.entries(snapshots?.[storage]?.counts ?? {})) {
      if (count > 0) add(name, { place, slot: '', count, older })
    }
  }
  return [...held.values()]
}

// Index once per catalog / expansion change. Keep inputs, outputs, spelling variants and Sky tests.
export function inventoryQuestIndex(data: Data, sky: readonly PoskyQuest[], era: Era = currentEra()): Index {
  const byItem: Index['byItem'] = new Map()
  const byName: Index['byName'] = new Map()
  const flagged = new Set<string>()
  const add = (name: string, use: Link): void => {
    if (!name.trim()) return
    const id = key(name)
    const uses = byItem.get(id) ?? new Map<string, Link>()
    const old = uses.get(use.title)
    if (!old || use.reward) uses.set(use.title, use)
    byItem.set(id, uses)
  }
  for (const q of data.quests) {
    const d = data.details[q.page]
    const epic = EPICS.some(([, name]) => q.page === name + ' Epic Quest')
    const tag = q.eraTag && eraFromTag(q.eraTag)
    const later = !!tag && eraRank(tag) > eraRank(era)
    const use: Link = {
      title: q.name, page: q.page, level: q.minLevel, zone: q.startZone, era: q.eraTag,
      epic, later, repeat: q.repeatable,
      raid: d?.steps?.some(s => s.npc && data.npcs[s.npc]?.raid),
      uncertain: !epic && !later && questOutOfEra(q, era)
    }
    byName.set(fold(q.page), use)
    byName.set(fold(q.name), use)
    const skip = new Set(d?.notNeeded?.map(key))
    const link = (name: string, reward = false) => {
      if (skip.has(key(name))) return
      const entry = reward ? { ...use, reward: true } : use
      add(name, entry)
      const alias = questItemGameSpelling(name, data.items[name])
      if (alias) add(alias, entry)
    }
    for (const n of q.requiredItems ?? []) link(n)
    for (const n of d?.handIns ?? []) link(n.item)
    for (const step of d?.steps ?? []) {
      for (const n of [...(step.gives ?? []), ...(step.needs ?? [])]) link(n.item)
      for (const n of step.receives ?? []) link(n, true)
    }
    for (const n of q.rewards ?? []) link(n.name, true)
  }
  // A level 10 hand-in can make a component of a level 50 epic (Broom of Trilon).
  // Follow both explicit prerequisites and turn-ins made by other quests. Avoid cycles and
  // unrelated rewards of multi-reward pages. Preserve the direct quest for navigation.
  const makers = new Map<string, QuestEntry[]>()
  const pages = new Map(data.quests.map(q => [fold(q.page), q]))
  for (const q of data.quests) for (const r of q.rewards ?? []) {
    const k = key(r.name)
    makers.set(k, [...(makers.get(k) ?? []), q])
  }
  for (const root of data.quests) {
    const use = byName.get(fold(root.page))!
    if (!use.epic && ((use.level ?? 0) < 45 || use.later || use.uncertain)) continue
    const seen = new Set<string>()
    function walk(q: QuestEntry): void {
      if (seen.has(q.page)) return
      seen.add(q.page)
      const d = data.details[q.page]
      for (const name of d?.prereqQuests ?? []) {
        const page = pages.get(fold(name))
        if (page) walk(page)
      }
      const skip = new Set(d?.notNeeded?.map(key))
      const ingredients = [...(q.requiredItems ?? []), ...(d?.handIns ?? []).map(i => i.item),
        ...(d?.steps ?? []).flatMap(s => [...(s.needs ?? []), ...(s.gives ?? [])].map(n => n.item))]
      for (const name of ingredients) {
        if (skip.has(key(name))) continue
        const alias = questItemGameSpelling(name, data.items[name])
        for (const item of alias ? [name, alias] : [name]) {
          if (q !== root) add(item, { ...use, via: q.name })
          for (const maker of makers.get(key(item)) ?? []) {
            if (maker.page !== q.page && !byName.get(fold(maker.page))?.later && !byName.get(fold(maker.page))?.epic) walk(maker)
          }
        }
      }
    }
    walk(root)
  }
  for (const [name, info] of Object.entries(data.items)) {
    if (info.flags?.some(f => /^quest( item)?$/i.test(f))) flagged.add(key(info.page ?? name))
  }
  for (const q of sky) {
    const use = { title: q.className + ' · ' + q.name, sky: true, zone: 'Plane of Sky' }
    byName.set(fold(use.title), use)
    for (const n of q.items) add(n.name, use)
    if (q.rune) add(q.rune, use)
    if (q.reward) add(q.reward, { ...use, reward: true })
  }
  return { byItem, byName, flagged }
}

export interface RankOptions {
  level?: number
  progress?: Pick<QuestProgressState, 'plan' | 'pins'>
  fresh: boolean
  ready: boolean
}

function decision(h: Holding, marks: Marks | undefined, uses: Link[], o: RankOptions): [Tier, string, string] {
  const keep = 'Keep'
  const check = 'Check before removing'
  if (uses.some(u => u.epic)) return ['Epic', uses.some(u => u.epic && !u.via) ? 'Part of an epic quest' : 'Epic prerequisite', keep]
  if (uses.some(u => u.page && (o.progress?.plan.includes(u.page) || o.progress?.pins.includes(u.page)))) return ['High', 'Planned or starred quest', keep]
  if (uses.some(u => u.sky || u.raid)) return ['High', 'Plane of Sky or raid quest', keep]
  const levels = uses.filter(u => !u.later && !u.uncertain).map(u => u.level ?? 0)
  const highest = Math.max(0, ...levels)
  if (highest >= 45) return ['High', 'Level ' + highest + '+ quest', keep]
  if (highest > 20) return ['Useful', 'Level ' + highest + '+ quest', keep]
  if (!uses.length) return ['Review', 'Quest tag without a known quest', check]
  if (uses.some(u => u.reward)) return ['Review', 'Quest reward or intermediate item', keep]
  if (uses.some(u => u.uncertain || (!u.later && !u.level))) return ['Review', 'Quest level or availability unclear', check]
  if (!marks || !o.ready) return ['Review', 'Incomplete item or character data', check]
  if (marks.recipes || marks.lore || marks.noTrade || marks.equipment || uses.some(u => u.repeat)) {
    return ['Review', marks.recipes ? 'Also used in crafting' : marks.equipment ? 'Gear or usable effect' :
      marks.noTrade || marks.lore ? 'No Trade or Lore item' : 'Repeatable quest', check]
  }
  if (h.base !== h.name || /\b(key|keys|seal|access|token|ring of|medallion|fragment|insignia|shard)\b/i.test(h.name) ||
    h.locations.some(l => !['Bags', 'Bank', 'Shared Bank', hoard].includes(l.place))) {
    return ['Review', 'Special item, variant or protected location', check]
  }
  if (!o.fresh || h.locations.some(l => l.older !== undefined)) return ['Review', 'Refresh the export before cleanup', check]
  if (uses.every(u => u.later)) return ['Cleanup', 'Only later expansions listed', 'Consider deleting if you won’t save it for later']
  if (uses.some(u => u.later)) return ['Review', 'Also used in a later expansion', check]
  if (!o.level || o.level - highest < 20) return ['Review', 'Low-level quest may still be relevant', check]
  return ['Cleanup', 'Only level ' + highest + ' or lower quests', 'Consider deleting if finished or unwanted']
}

export function rankInventory(holdings: Holding[], index: Index, marks: Record<string, Marks>, o: RankOptions): Ranked[] {
  const rows: Ranked[] = []
  for (const h of holdings) {
    const m = Object.prototype.hasOwnProperty.call(marks, h.base) ? marks[h.base] : undefined
    const id = key(h.base)
    const hits = new Map(index.byItem.get(id))
    for (const label of m?.quests ?? []) {
      const link = index.byName.get(fold(label)) ?? { title: label, uncertain: true }
      if (!hits.has(link.title)) hits.set(link.title, link)
    }
    const flagged = !!m?.questFlag || index.flagged.has(id)
    if (!hits.size && !flagged && !m?.quest) continue
    const planned = (u: Link) => Number(!!u.page && !!(o.progress?.plan.includes(u.page) || o.progress?.pins.includes(u.page)))
    const uses = [...hits.values()].sort((a,b) => Number(!!b.epic) - Number(!!a.epic) || planned(b) - planned(a) || Number(!!b.sky) - Number(!!a.sky)
      || Number(!!a.later) - Number(!!b.later) || (b.level ?? 0) - (a.level ?? 0))
    const [tier, reason, advice] = decision(h, m, uses, o)
    const count = h.locations.reduce((n, l) => n + (l.older === undefined ? l.count : 0), 0)
    rows.push({ ...h, tier, reason, advice, uses, count, flagged, known: !!m })
  }
  return rows.sort((a,b) => tiers.indexOf(a.tier) - tiers.indexOf(b.tier) || Number(!a.count) - Number(!b.count) ||
    (b.uses[0]?.level ?? 0) - (a.uses[0]?.level ?? 0) || a.name.localeCompare(b.name))
}
