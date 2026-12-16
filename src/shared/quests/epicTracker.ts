// One graph per epic. Never merge identical item nodes across different class routes.
// Progress uses the same character, page and node keys as Quests, its plan and overlay.
import type { QuestEntry } from '../types'
import { EPICS } from './epicRoutes'
import { buildQuestGraph } from './questGraph'
import { questCountKey } from './questEvidence'
import { questHeldNeed } from './questHeld'
import { nodeTickOf } from './questProgressStore'
import { questNodeYields, questYieldHave } from './questGraphView'
import { graphEvidenceRead, sameGraphEvidence, type GraphEvidenceRead } from './questGraphReuse'
import { questNodeSays } from './questSay'
import { questRowOutOfEra } from './questSourceEra'
import { questItemShownName } from './questItemCard'
import { zoneDisplay } from './questZone'
import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import type { QuestDetailIndex, QuestEvidence, QuestItemIndex, QuestNpcIndex, QuestProgressState, QuestStep } from './types'

export interface EpicData {
  byPage: ReadonlyMap<string, QuestEntry>
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
}

export interface EpicRow {
  node: QuestGraphNode
  order: number
  part: string
  done: boolean
  optional: boolean
  action: string
  zone: string
  loc: string
  note: string
  warn: string
  commands: string[]
  supplies: { name: string; label: string; have: number; need: number }[]
  drops: { mob: string; zone: string; item: string; uncertain?: boolean }[]
}

export interface EpicSection {
  title: string
  rows: EpicRow[]
  total: number
  done: number
}

export interface Epic {
  code: typeof EPICS[number][0]
  name: string
  page: string
  reward: string
  sections: EpicSection[]
  next?: EpicRow
  done: number
  total: number
  ready: EpicRow[]
  finished: boolean
  note: string
}

// December 9–15 Legends hotfixes and wiki revisions 208964, 209319 and 207185.
// Preserve step IDs across the small corrections, including previously saved ticks.
const tips: Record<string, string> = {
  BER: 'Keras accepts Berserker as a secondary class, including on the later hails.',
  BST: 'Keep the seals, containers and both claws. Confirm unnamed containers and encounter steps manually.',
  MAG: 'Leave room in your spellbook before the final exchange. The Plane of Sky trigger works in instances.',
  MNK: 'Already have the Robe of the Lost Circle? The robe drop from Brother Qwinn or Zephyl bypasses the tailoring route.',
  NEC: 'The first hails are optional. For the Manisi Herb, also check the Royal Sarnak Herbalist in Chardok.',
  PAL: 'The Plane of Sky trigger phrase was fixed for instances on December 10.',
  SHD: 'The opening letter and tome are optional. Check for indifferent before trading. If you missed Marl, return the token to Lhranc in City of Mist to resume.',
  SHM: 'The booklet needs Kindly. Check Ally before handing over the tear and maximum Ally before handing in the scale.',
  WIZ: 'This follows the Broken Golem route. The old Cazic’s Skin route is separate in the full guide.'
}

function routeSteps(code: string, steps: QuestStep[]): QuestStep[] {
  if (code === 'WIZ') {
    const end = steps.findIndex(s => s.receives?.includes('Staff of the Four'))
    if (end > 0 && steps.slice(0, end).some(s => s.npc === 'a broken golem')) {
      return steps.slice(0, end + 1).map(s => ({ ...s, part: s.order < 7 ? 'Arantir’s ring' : s.order < 13 ? 'The three staves' : 'Staff of the Four' }))
    }
  }
  if (code === 'BER') {
    const zones: Record<string, string> = { 'Impervious Bloodbeast': 'Lake of Ill Omen', "Berserker's Image": 'Field of Bone', 'Mardic Crimsonsteel': 'Field of Bone', 'Praklion of the Cauldron': "Dagnor's Cauldron", 'Treanik Ireblade': "Dagnor's Cauldron", 'Raving Goblinmaster': "Warslik's Woods", 'Lurking Hopeful': "Warslik's Woods" }
    // The December page repeats four earlier checklist lines inside the last trial.
    return steps.filter(s => !(s.kind === 'other' && /LoIO|Impervious Bloodbeast/.test(s.text))).map(s => ({ ...s, zone: s.zone ?? zones[s.npc ?? ''] }))
  }
  if (code === 'SHM') return steps.map(s => s.npc === 'a lesser spirit' ? {
    ...s, part: 'The lesser spirit', note: 'Trigger the spirit by killing one of the four named targets in the opening section. Speak to it at the kill site. ' + (s.note ?? '')
  } : s)
  if (code === 'MAG') return steps.map(s => s.part?.includes('(Optional)') ? { ...s, optional: true } : s)
  if (code === 'MNK') return steps.map(s => s.kind === 'other' && s.text.startsWith('SUPER DUPER') ? { ...s, role: 'advice' } : s)
  if (code === 'SHD') return steps.map(s => {
    if (s.part === 'The Letter to Duriek' || s.part === 'The Dusty Tome') return { ...s, optional: true }
    if (s.kind === 'give' && s.npc === 'Lhranc' && s.gives?.some(g => g.item === 'Corrupted Ghoulbane')) return { ...s, receives: ["Lhranc's Token"] }
    if (s.npc === 'Marl Kastane' && s.receives?.includes("Innoruuk's Curse")) return { ...s, gives: [{ item: "Lhranc's Token" }] }
    return s
  })
  if (code === 'NEC') return steps.map(s => s.kind === 'talk' && s.npc === 'Kazen Fecae' ? { ...s, optional: true } : s)
  return steps
}

interface EpicContext {
  data: EpicData
  progress: QuestProgressState
  evidence: QuestEvidence
}

function build(code: string, q: QuestEntry, { data, progress, evidence }: EpicContext) {
  const detail = data.details[q.page]
  const steps = routeSteps(code, detail.steps ?? [])
  // A prerequisite covered in full by the epic's own steps isn't another mandatory quest.
  const route = { ...detail, steps, ...(code === 'WIZ' ? { handIns: [] } : {}), ...(code === 'MNK' || code === 'SHD' ? { prereqQuests: [] } : {}) }
  const graph = buildQuestGraph({
    quests: [q], details: { ...data.details, [q.page]: route }, catalog: p => data.byPage.get(p),
    items: data.items, npcs: data.npcs, progress, evidence, options: { countKey: questCountKey, combineYields: true }
  })
  return { graph, steps }
}

const closed = (n: QuestGraphNode): boolean => n.state === 'done' || n.state === 'held' || n.state === 'met'
const words = (a: (string | undefined)[]): string => [...new Set(a.filter(Boolean))].join(' ')

// Some shopping/forage instructions become item leaves. Place those back in the guide's
// chapter, and place a recipe's implicit ingredients just before the recipe.
function indexSteps(steps: QuestStep[], graph: QuestGraph) {
  const byId = new Map(steps.map(s => [s.id, s]))
  const gets = new Map<string, QuestStep>()
  for (const s of steps) {
    if (['get', 'buy', 'loot'].includes(s.kind)) {
      for (const i of [...(s.needs ?? []).map(x => x.item), ...(s.receives ?? [])]) gets.set(questCountKey(i), s)
    }
  }
  const direct = (n: QuestGraphNode) => n.step ? byId.get(n.step.id.split('~')[0]) : n.item ? gets.get(questCountKey(n.item)) : undefined
  return (n: QuestGraphNode) => {
    const step = direct(n)
    const parent = n.parents.map(k => graph.byKey.get(k)).flatMap(p => p ? [direct(p)] : []).find(s => s !== undefined)
    return { step, parent }
  }
}

type AddDrop = (mob: string, zone: string, item: string, uncertain?: boolean) => void

function addSources(n: QuestGraphNode, data: EpicData, target: { zone: string; item: string }, add: AddDrop): void {
  const { zone, item } = target
  const source = (name: string, place?: string, witness?: string) =>
    add(name, zoneDisplay(place) ?? zone, item, !!witness && witness !== 'both')
  for (const src of n.sources?.shown ?? []) source(src.name, src.zone, src.witness)
  for (const src of data.items[item]?.sources ?? []) {
    if (src.kind === 'dropped' && src.from && !questRowOutOfEra(src)) source(src.from, src.zone, src.witness)
  }
  if (item === 'Immortals') {
    for (const mob of ['Guardian of Felia', 'A Lava Walker', 'A Wandering Wurm', 'Black Scar']) add(mob, 'Skyfire Mountains', item)
  }
  if (item === 'Manisi Herb') add('Royal Sarnak Herbalist', 'Chardok', item)
}

function dropsFor(n: QuestGraphNode, data: EpicData, zone: string): EpicRow['drops'] {
  const drops: EpicRow['drops'] = []
  const add = (mob: string, where: string, item: string, uncertain = false) => {
    if (!drops.some(d => d.mob.toLowerCase() === mob.toLowerCase() && d.zone === where && d.item === item)) {
      drops.push({ mob, zone: where, item, uncertain })
    }
  }
  if (n.kind !== 'kill' && n.kind !== 'item') return drops
  const names = questNodeYields(n)
  if (!names.length && n.npc) add(n.npc, zone, 'Encounter')
  for (const item of names) {
    if (n.kind === 'kill' && n.npc) add(n.npc, zone, item)
    addSources(n, data, { zone, item }, add)
  }
  return drops
}

function suppliesFor(n: QuestGraphNode, graph: QuestGraph, data: EpicData, evidence: QuestEvidence): EpicRow['supplies'] {
  const inputs = n.gives?.length ? n.gives : n.kind === 'combine'
    ? n.kids.flatMap((k,i) => {
      const child = graph.byKey.get(k)
      return child?.item && n.kidCounts[i] > 0 ? [{ item: child.item, count: n.kidCounts[i] }] : []
    }) : []
  if (inputs.length) return inputs.map(g => {
    const kid = n.kids.map(k => graph.byKey.get(k)).find(k => k && questNodeYields(k).includes(g.item))
    return { name: g.item, label: questItemShownName(g.item, data.items[g.item]), have: evidence.held[questCountKey(g.item)] ?? 0, need: Math.max(g.count ?? 1, kid?.sameItemNeed ?? 0) }
  })
  return questNodeYields(n).map(name => ({
    name, label: questItemShownName(name, data.items[name]), have: questYieldHave(n, name), need: questHeldNeed(n)
  }))
}

interface RowSteps {
  step?: QuestStep
  parent?: QuestStep
}

function fallbackZone(n: QuestGraphNode, parent?: QuestStep): string | undefined {
  if (n.kind === 'coin' && parent?.zone != null) return parent.zone
  if (n.item === 'Jagged Claw of Rending') return 'Butcherblock Mountains'
}

function rowNpc(n: QuestGraphNode, step: QuestStep | undefined, data: EpicData) {
  const npc = n.npc ?? step?.npc ?? n.from
  return npc ? data.npcs[npc] : undefined
}

function rowPlace(n: QuestGraphNode, { step, parent }: RowSteps, data: EpicData) {
  const info = rowNpc(n, step, data)
  const npcZone = info?.zones?.[0]
  const place = step?.zone ?? n.zone ?? npcZone ?? (n.quest ? data.byPage.get(n.quest)?.startZone : undefined)
  const zone = zoneDisplay(place ?? fallbackZone(n, parent)) ?? ''
  return { zone, loc: rowLocation(zone, step, info) }
}

function rowLocation(zone: string, step: QuestStep | undefined, info: QuestNpcIndex[string] | undefined): string {
  const at = step?.loc ?? (zone === zoneDisplay(info?.zones?.[0]) ? info?.loc : undefined)
  return at ? [at.y, at.x, at.z].filter(v => v !== undefined).join(', ') : ''
}

function actionText(n: QuestGraphNode, step?: QuestStep): string {
  const useStep = n.kind === 'other' || (n.kind === 'combine' && !n.item) ||
    !!step?.id.startsWith('bst-') || (n.kind === 'item' && step?.kind === 'get')
  return useStep ? step?.text ?? n.text ?? n.verb : n.verb
}

function rowNotes(n: QuestGraphNode, action: string, step?: QuestStep): string {
  return words([step?.note ?? n.note, n.fetch ? 'Retrieve stored items before traveling.' : undefined,
    ...(n.notes ?? []), step?.text !== action && step?.text !== n.verb ? step?.text : undefined])
}

function sectionName({ step, parent }: RowSteps, isRoot: boolean): string {
  const part = step?.part ?? parent?.part
  if (part?.startsWith('Kill Brother Zephyl')) return 'Robe of the Lost Circle'
  if (part) return part
  return isRoot ? 'Final exchange' : 'Preparations'
}

function rowOrder(n: QuestGraphNode, { step, parent }: RowSteps, isRoot: boolean): number {
  if (step) return step.order + (n.step?.id.endsWith('~after') ? 0.2 : 0)
  if (parent) return parent.order - 0.2
  return isRoot ? 10000 : -1
}

function optionalRow(n: QuestGraphNode, { step, parent }: RowSteps): boolean {
  return !!n.optional || !!step?.optional || (!step && !!parent?.optional)
}

function describe(n: QuestGraphNode, steps: RowSteps, graph: QuestGraph, { data, evidence }: EpicContext): EpicRow {
  const { step } = steps
  const { zone, loc } = rowPlace(n, steps, data)
  const action = actionText(n, step)
  const isRoot = graph.roots.includes(n.key)
  const drops = dropsFor(n, data, zone)
  const supplies = suppliesFor(n, graph, data, evidence)
  if (step?.id === 'bst-final') {
    const name = 'Jagged Claw of Rending'
    supplies.push({ name, label: name, have: evidence.held[questCountKey(name)] ?? 0, need: 2 })
  }
  return {
    node: n, done: closed(n), action, zone: zone || (drops.find(d => d.zone)?.zone ?? ''), loc,
    note: rowNotes(n, action, step), warn: words([n.warn, step?.warn, ...(n.pageWarns ?? [])]),
    commands: questNodeSays(n), supplies, drops,
    optional: optionalRow(n, steps),
    part: sectionName(steps, isRoot), order: rowOrder(n, steps, isRoot)
  }
}

function applyFinalRewards(rows: EpicRow[], graph: QuestGraph, code: string, { evidence, progress }: EpicContext): boolean {
  // A final weapon is stronger evidence than an intermediate reward. Keep the two Ranger
  // rewards independent, and respect taking an inferred check back by hand.
  const held = (name: string) => (evidence.held[questCountKey(name)] ?? 0) > 0
  for (const r of rows) {
    const n = r.node
    if (!graph.roots.includes(n.key) || !n.item || nodeTickOf(n, progress.ticks) === false) continue
    if (held(n.item) || code === 'WAR' && held('Blade of Strategy') && held('Blade of Tactics')) {
      r.done = true
      r.node = { ...n, state: 'held', why: 'held' }
    }
  }
  const finished = graph.roots.length > 0 && graph.roots.every(k => rows.some(r => r.node.key === k && r.done))
  if (finished) completeRequired(rows)
  return finished
}

function completeRequired(rows: EpicRow[]): void {
  // The final reward settles the route, without writing inferred steps into the player's save.
  for (const r of rows) {
    if (r.optional || r.done) continue
    r.done = true
    r.node = { ...r.node, state: 'done', why: 'parent' }
  }
}

function groupRows(rows: EpicRow[]): EpicSection[] {
  const sections: EpicSection[] = []
  for (const r of rows) {
    const last = sections.at(-1)
    if (last?.title !== r.part) sections.push({ title: r.part, rows: [r], total: 0, done: 0 })
    else last.rows.push(r)
  }
  for (const s of sections) {
    s.total = s.rows.filter(r => !r.optional).length
    s.done = s.rows.filter(r => !r.optional && r.done).length
  }
  return sections
}

function summarize(entry: typeof EPICS[number], ctx: EpicContext) {
  const { data, evidence } = ctx
  const [code, name, reward] = entry
  const page = name + ' Epic Quest'
  const q = data.byPage.get(page)
  if (!q || !data.details[page]?.steps?.length) return undefined
  const { graph, steps } = build(code, q, ctx)
  const lookup = indexSteps(steps, graph)
  const rows = graph.nodes.map(n => describe(n, lookup(n), graph, ctx)).sort((a,b) => a.order - b.order)
  const finished = applyFinalRewards(rows, graph, code, ctx)
  const sections = groupRows(rows)
  const required = rows.filter(r => !r.optional)
  const pending = finished ? [] : required.filter(r => !r.done)
  const ready = pending.filter(r => r.node.state === 'ready' && !r.node.fetch &&
    (r.node.kind !== 'hand' && r.node.kind !== 'combine' || r.supplies.every(i => i.have >= i.need)))
  const next = pending[0]
  const epic: Epic = { code, name, reward, page, sections, next, finished, ready,
    done: required.length - pending.length, total: required.length, note: tips[code] ?? '' }
  const read = graphEvidenceRead(graph, evidence, questCountKey)
  // Supplementary inputs (including the two alternate Warrior forms) also invalidate a cached view.
  const extra = new Set(rows.flatMap(r => r.supplies.map(s => questCountKey(s.name))))
  if (code === 'WAR') for (const blade of ['Blade of Strategy', 'Blade of Tactics']) extra.add(questCountKey(blade))
  const missing = [...extra].filter(k => !read.keys.includes(k))
  return { epic, read: { ...read, keys: [...read.keys, ...missing], held: [...read.held, ...missing.map(k => evidence.held[k])],
    from: [...read.from, ...missing.map(k => evidence.heldFrom?.[k])], looted: [...read.looted, ...missing.map(k => evidence.looted[k])] } }
}

// One cache per mounted tracker. A combat push that changed no relevant item or kill
// should not rebuild sixteen graphs. The parent remounts on a character change.
export function epicReader() {
  const cache = new Map<string, { data: EpicData; progress: QuestProgressState; read: GraphEvidenceRead; epic: Epic }>()
  return (data: EpicData, progress: QuestProgressState, evidence: QuestEvidence): Epic[] => EPICS.flatMap(entry => {
    const prior = cache.get(entry[0])
    if (prior?.data === data && prior.progress === progress && sameGraphEvidence(prior.read, evidence)) return [prior.epic]
    const result = summarize(entry, { data, progress, evidence })
    if (!result) return []
    cache.set(entry[0], { ...result, data, progress })
    return [result.epic]
  })
}
