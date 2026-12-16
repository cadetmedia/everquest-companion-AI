import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { QuestData } from '../src/shared/types'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { addBeastlord, EPICS } from '../src/shared/quests/epicRoutes'
import { epicList, epicStages, epicTargets } from '../src/shared/quests/epicBoard'
import { epicReader, type Epic } from '../src/shared/quests/epicTracker'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { nodeTickKeys, setTicks, startQuestOver } from '../src/shared/quests/questProgressStore'
import { questDoneBox } from '../src/shared/quests/questNodeLog'
import { EMPTY_QUEST_EVIDENCE as empty, EMPTY_QUEST_PROGRESS as initial } from '../src/shared/quests/types'

const json = (name: string): unknown => JSON.parse(readFileSync('src/renderer/src/data/eqlegends/' + name + '.json', 'utf8'))
const { quests } = json('quests') as QuestData
const pack = addBeastlord({ quests, ...loadQuestPack({ quests, details: json('questDetails'), items: json('questItems'), npcs: json('questNpcs') }) })
const data = { ...pack, byPage: new Map(pack.quests.map(q => [q.page, q])) }
const read = epicReader()
const withItems = (code: string, ...items: string[]): Epic => {
  const held: Record<string, number> = {}
  for (const item of items) {
    const k = questCountKey(item)
    held[k] = (held[k] ?? 0) + 1
  }
  return read(data, initial, { ...empty, held }).find(e => e.code === code)!
}
const rows = (e: Epic) => e.sections.flatMap(s => s.rows)

test('all 16 Legends epics offer guidance, named encounters and independent progress keys', () => {
  const all = read(data, initial, empty)
  assert.equal(all.length, 16)
  assert.equal(new Set(all.map(e => e.page)).size, 16)
  for (const e of all) {
    assert.ok(e.next?.action, e.name)
    assert.ok(e.sections.length > 1, e.name)
    assert.ok(rows(e).some(r => r.drops.length > 0), e.name)
    for (const r of rows(e)) {
      assert.ok(nodeTickKeys(r.node).some(k => k.startsWith(e.page + '|')), e.name + ' ' + r.action)
      if (r.node.kind === 'kill' || r.node.kind === 'hand') assert.ok(r.zone, e.name + ' ' + r.action)
    }
  }
})

for (const [, name] of EPICS) test(name + ' can advance step by step to the reward and start over', () => {
  const page = name + ' Epic Quest'
  const one = { ...data, byPage: new Map([[page, data.byPage.get(page)!]]) }
  const get = epicReader()
  let progress = initial
  const seen = new Set<string>()
  for (;;) {
    const [e] = get(one, progress, empty)
    if (e.finished) {
      assert.equal(e.done, e.total)
      assert.equal(e.next, undefined)
      assert.ok(e.sections.every(s => s.done === s.total))
      break
    }
    const r = e.next!
    assert.ok(r && !r.optional, page)
    assert.ok(!seen.has(r.node.key), 'Stuck at ' + r.action)
    seen.add(r.node.key)
    const box = questDoneBox(r.node, progress.ticks, { full: false, loading: false })!
    assert.equal(box.next, true)
    progress = setTicks(progress, box.keys, box.next)
  }
  assert.equal(get(one, startQuestOver(progress, page, 5000), empty)[0].done, 0)
})

test('Monk robe changes the next section, two identical pipe names still need two copies', () => {
  const monk = withItems('MNK', 'Robe of the Lost Circle', 'A Metal Pipe')
  assert.equal(monk.next!.zone, 'Chardok')
  assert.deepEqual(monk.next!.supplies.map(i => [i.have,i.need]), [[1,2]])
  const book = withItems('MNK', 'Robe of the Whistling Fists')
  assert.equal(book.next!.zone, 'Skyfire Mountains')
  assert.ok(book.next!.drops.some(d => d.mob === 'Guardian of Felia'))
  assert.equal(book.finished, false)
  assert.ok(withItems('MNK','Celestial Fists +10').finished)
})

test('both Ranger rewards, either complete Warrior form, and no cross-epic completion', () => {
  assert.equal(withItems('RNG','Swiftwind').finished, false)
  assert.equal(withItems('RNG','Earthcaller').finished, false)
  assert.ok(withItems('RNG','Swiftwind','Earthcaller').finished)
  assert.equal(withItems('WAR', 'Blade of Tactics').finished, false)
  assert.ok(withItems('WAR', 'Blade of Tactics','Blade of Strategy').finished)
  assert.ok(withItems('WAR', 'Jagged Blade of War').finished)
  assert.equal(withItems('MNK','Jagged Blade of War').done, 0)
})

test('Beastlord route is idempotent and counts one box of four pieces, with two gem sources', () => {
  assert.equal(addBeastlord(data), data)
  const bst = withItems('BST','Gem of the Void')
  const gems = rows(bst).find(r => r.node.item === 'Gem of the Void')!
  assert.deepEqual(gems.supplies.map(i => [i.have,i.need]), [[1,2]])
  assert.ok(gems.drops.some(d => d.mob === 'Spectral Commander'))
  assert.deepEqual(rows(bst).find(r => r.node.step?.id === 'bst-claws')!.supplies.map(s => s.need), [2,1,1])
  assert.equal(withItems('BST','Ancient War Commendation').next?.node.npc, 'Elder Animist Dumu')
})

test('post-revamp Wizard route and the Shadow Knight recovery exchange', () => {
  const wiz = rows(withItems('WIZ'))
  assert.ok(wiz.some(r => r.node.npc === 'a broken golem'))
  assert.ok(!wiz.some(r => r.supplies.some(i => i.name === "Cazic's Skin")))
  const sk = withItems('SHD')
  assert.equal(sk.next?.node.item, 'Ghoulbane')
  assert.ok(rows(sk).some(r => r.node.npc === 'Marl Kastane' && r.supplies.some(i => i.name === "Lhranc's Token")))
})

test('recorded hand-in advances even after consumption, undo applies only to this character', () => {
  const ev = { ...empty, handIns: [{ npc: 'Elder Animist Dumu', ts: 100, item: 'Ancient War Commendation', count: 1 }] }
  const first = read(data, initial, ev).find(e => e.code === 'BST')!
  assert.equal(first.next?.part, 'The six spirits')
  const keys = nodeTickKeys(first.next!.node)
  const next = setTicks(initial, keys, true)
  assert.notEqual(read(data, next, ev).find(e => e.code === 'BST')!.next?.node.key, first.next?.node.key)
  assert.equal(read(data, setTicks(next, keys, null), ev).find(e => e.code === 'BST')!.next?.node.key, first.next?.node.key)
  assert.equal(read(data, initial, empty).find(e => e.code === 'BST')!.done, 0)
})

test('epic filters keep starred classes first and count completions across the entire roster', () => {
  const all = read(data, initial, empty)
  const monk = all.find(e => e.code === 'MNK')!
  const ranger = all.find(e => e.code === 'RNG')!
  const opts = { mine: [monk.code], pins: [ranger.page], search: '' }
  const { list } = epicList(all, { ...opts, filter: 'All' })
  assert.deepEqual(list.slice(0, 2).map(e => e.code), ['RNG', 'MNK'])
  const found = epicList([monk, { ...ranger, finished: true }], { ...opts, filter: 'My classes', search: '  FISTS ' })
  assert.deepEqual(found.list, [monk])
  assert.equal(found.completed, 1)
})

test('epic targets exclude held drops and finished routes while chapter positions survive hiding', () => {
  const monk = withItems('MNK')
  const matches = epicTargets([monk], '  skyfire ', false)
  assert.ok(matches.some(t => t.d.item === 'Immortals'))
  assert.ok(!epicTargets([withItems('MNK', 'Immortals')], '', true).some(t => t.d.item === 'Immortals'))
  assert.equal(epicTargets([{ ...monk, finished: true }], '', true).length, 0)
  const advanced = withItems('MNK', 'Robe of the Lost Circle')
  const hidden = epicStages(advanced, true)
  assert.equal(hidden.current, epicStages(advanced, false).current)
  assert.equal(hidden.sections.length, advanced.sections.length)
  assert.ok(hidden.sections.every(section => section.rows.every(row => !row.done)))
})
