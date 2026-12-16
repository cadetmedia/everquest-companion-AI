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
import type { QuestDetailIndex, QuestItemIndex, QuestNpcIndex, QuestProgressState, QuestStep } from './types'

export const FRESH_MS = 24 * 60 * 60 * 1000
export const tiers = ['Epic', 'High', 'Useful', 'Review', 'Cleanup'] as const
export type Tier = typeof tiers[number]
export type Marks = Pick<ItemMarks, 'quest' | 'quests' | 'lore' | 'noTrade' | 'recipes' | 'equipment' | 'questFlag'>
export interface Location { place: string; slot: string; count: number; older?: number }
export interface Holding { name: string; base: string; locations: Location[] }
export interface Link {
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
interface Data { quests: readonly QuestEntry[]; details: QuestDetailIndex; items: QuestItemIndex; npcs: QuestNpcIndex }
interface Index { byItem: Map<string, Map<string, Link>>; byName: Map<string, Link>; flagged: Set<string> }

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

type AddUse = (name: string, use: Link) => void

function itemWriter(byItem: Index['byItem']): AddUse {
  return (name, use) => {
    if (!name.trim()) return
    const id = key(name)
    const uses = byItem.get(id) ?? new Map<string, Link>()
    if (!uses.has(use.title) || use.reward) uses.set(use.title, use)
    byItem.set(id, uses)
  }
}

function questLink(q: QuestEntry, data: Data, era: Era): Link {
  const epic = EPICS.some(([, name]) => q.page === name + ' Epic Quest')
  const tag = q.eraTag && eraFromTag(q.eraTag)
  const later = !!tag && eraRank(tag) > eraRank(era)
  return {
    title: q.name, page: q.page, level: q.minLevel, zone: q.startZone, era: q.eraTag,
    epic, later, repeat: q.repeatable,
    raid: data.details[q.page]?.steps?.some(s => s.npc && data.npcs[s.npc]?.raid),
    uncertain: !epic && !later && questOutOfEra(q, era)
  }
}

function spellings(name: string, data: Data): string[] {
  const alias = questItemGameSpelling(name, data.items[name])
  return alias ? [name, alias] : [name]
}

// Preserve the order in which steps introduce items. Only inputs lead to other quests.
function indexItems(q: QuestEntry, data: Data, use: Link, add: AddUse): string[] {
  const detail = data.details[q.page]
  const inputs: string[] = []
  const skip = new Set(detail?.notNeeded?.map(key))
  function link(name: string, reward = false): void {
    if (skip.has(key(name))) return
    const entry = reward ? { ...use, reward: true } : use
    for (const item of spellings(name, data)) {
      add(item, entry)
      if (!reward) inputs.push(item)
    }
  }
  for (const n of q.requiredItems ?? []) link(n)
  for (const n of detail?.handIns ?? []) link(n.item)
  indexStepItems(detail?.steps ?? [], link)
  for (const n of q.rewards ?? []) link(n.name, true)
  return inputs
}

function indexStepItems(steps: readonly QuestStep[], link: (name: string, reward?: boolean) => void): void {
  for (const step of steps) {
    for (const n of step.gives ?? []) link(n.item)
    for (const n of step.needs ?? []) link(n.item)
    for (const name of step.receives ?? []) link(name, true)
  }
}

interface QuestLinks {
  pages: Map<string, QuestEntry>
  makers: Map<string, QuestEntry[]>
  inputs: Map<QuestEntry, string[]>
  byName: Index['byName']
}

function indexQuests(data: Data, era: Era, byName: Index['byName'], add: AddUse): QuestLinks {
  const pages = new Map<string, QuestEntry>()
  const inputs = new Map<QuestEntry, string[]>()
  const makers = new Map<string, QuestEntry[]>()
  for (const q of data.quests) {
    const use = questLink(q, data, era)
    pages.set(fold(q.page), q)
    byName.set(fold(q.page), use)
    byName.set(fold(q.name), use)
    inputs.set(q, indexItems(q, data, use, add))
    for (const reward of q.rewards ?? []) {
      const id = key(reward.name)
      makers.set(id, [...(makers.get(id) ?? []), q])
    }
  }
  return { pages, makers, inputs, byName }
}

function isComponent(q: QuestEntry, byName: Index['byName']): boolean {
  const use = byName.get(fold(q.page))
  return !use?.later && !use?.epic
}

// A low-level hand-in can make a component of a high-level quest. Follow only
// inputs and explicit prerequisites. Each root gets its own cycle guard.
function linkComponents(data: Data, links: QuestLinks, root: QuestEntry, add: AddUse): void {
  const use = links.byName.get(fold(root.page))
  if (!use || (!use.epic && ((use.level ?? 0) < 45 || use.later || use.uncertain))) return
  const seen = new Set<string>()
  const walk = (q: QuestEntry): void => {
    if (seen.has(q.page)) return
    seen.add(q.page)
    for (const name of data.details[q.page]?.prereqQuests ?? []) {
      const page = links.pages.get(fold(name))
      if (page) walk(page)
    }
    for (const item of links.inputs.get(q) ?? []) {
      if (q !== root) add(item, { ...use, via: q.name })
      for (const maker of links.makers.get(key(item)) ?? []) {
        if (isComponent(maker, links.byName)) walk(maker)
      }
    }
  }
  walk(root)
}

// Index once per catalog / expansion change. Keep inputs, outputs, spelling variants and Sky tests.
export function inventoryQuestIndex(data: Data, sky: readonly PoskyQuest[], era: Era = currentEra()): Index {
  const byItem: Index['byItem'] = new Map()
  const byName: Index['byName'] = new Map()
  const flagged = new Set<string>()
  const add = itemWriter(byItem)
  const links = indexQuests(data, era, byName, add)
  for (const root of data.quests) linkComponents(data, links, root, add)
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

type Decision = [Tier, string, string]
const review = (reason: string): Decision => ['Review', reason, 'Check before removing']

function planned(u: Link, progress: RankOptions['progress']): boolean {
  if (!progress || !u.page) return false
  return progress.plan.includes(u.page) || progress.pins.includes(u.page)
}

function priority(uses: Link[], highest: number, progress: RankOptions['progress']): Decision | undefined {
  if (uses.some(u => u.epic)) {
    const direct = uses.some(u => u.epic && !u.via)
    return ['Epic', direct ? 'Part of an epic quest' : 'Epic prerequisite', 'Keep']
  }
  if (uses.some(u => planned(u, progress))) return ['High', 'Planned or starred quest', 'Keep']
  if (uses.some(u => !!u.sky || !!u.raid)) return ['High', 'Plane of Sky or raid quest', 'Keep']
  if (highest > 20) return [highest >= 45 ? 'High' : 'Useful', `Level ${highest}+ quest`, 'Keep']
  if (!uses.length) return review('Quest tag without a known quest')
  if (uses.some(u => u.reward)) return ['Review', 'Quest reward or intermediate item', 'Keep']
  if (uses.some(u => !!u.uncertain || (!u.later && !u.level))) return review('Quest level or availability unclear')
}

function protection(h: Holding, marks: Marks | undefined, uses: Link[], o: RankOptions): Decision | undefined {
  if (!marks || !o.ready) return review('Incomplete item or character data')
  if (marks.recipes) return review('Also used in crafting')
  if (marks.equipment) return review('Gear or usable effect')
  if (marks.noTrade || marks.lore) return review('No Trade or Lore item')
  if (uses.some(u => u.repeat)) return review('Repeatable quest')
  if (h.base !== h.name || /\b(key|keys|seal|access|token|ring of|medallion|fragment|insignia|shard)\b/i.test(h.name) ||
    h.locations.some(l => !['Bags', 'Bank', 'Shared Bank', hoard].includes(l.place))) {
    return review('Special item, variant or protected location')
  }
  if (!o.fresh || h.locations.some(l => l.older !== undefined)) return review('Refresh the export before cleanup')
}

function decision(h: Holding, marks: Marks | undefined, uses: Link[], o: RankOptions): Decision {
  const levels = uses.filter(u => !u.later && !u.uncertain).map(u => u.level ?? 0)
  const highest = Math.max(0, ...levels)
  const keep = priority(uses, highest, o.progress) ?? protection(h, marks, uses, o)
  if (keep) return keep
  if (uses.every(u => u.later)) return ['Cleanup', 'Only later expansions listed', 'Consider deleting if you won’t save it for later']
  if (uses.some(u => u.later)) return review('Also used in a later expansion')
  if (!o.level || o.level - highest < 20) return review('Low-level quest may still be relevant')
  return ['Cleanup', `Only level ${highest} or lower quests`, 'Consider deleting if finished or unwanted']
}

function usesFor(id: string, index: Index, marks: Marks | undefined, progress: RankOptions['progress']): Link[] {
  const hits = new Map(index.byItem.get(id))
  for (const label of marks?.quests ?? []) {
    const link = index.byName.get(fold(label)) ?? { title: label, uncertain: true }
    if (!hits.has(link.title)) hits.set(link.title, link)
  }
  return [...hits.values()].sort((a,b) => Number(!!b.epic) - Number(!!a.epic) ||
    Number(planned(b, progress)) - Number(planned(a, progress)) || Number(!!b.sky) - Number(!!a.sky) ||
    Number(!!a.later) - Number(!!b.later) || (b.level ?? 0) - (a.level ?? 0))
}

export function rankInventory(holdings: Holding[], index: Index, marks: Record<string, Marks>, o: RankOptions): Ranked[] {
  const rows: Ranked[] = []
  for (const h of holdings) {
    const m = Object.prototype.hasOwnProperty.call(marks, h.base) ? marks[h.base] : undefined
    const id = key(h.base)
    const flagged = !!m?.questFlag || index.flagged.has(id)
    const uses = usesFor(id, index, m, o.progress)
    if (!uses.length && !flagged && !m?.quest) continue
    const [tier, reason, advice] = decision(h, m, uses, o)
    const count = h.locations.reduce((n, l) => n + (l.older === undefined ? l.count : 0), 0)
    rows.push({ ...h, tier, reason, advice, uses, count, flagged, known: !!m })
  }
  return rows.sort((a,b) => tiers.indexOf(a.tier) - tiers.indexOf(b.tier) || Number(!a.count) - Number(!b.count) ||
    (b.uses[0]?.level ?? 0) - (a.uses[0]?.level ?? 0) || a.name.localeCompare(b.name))
}
