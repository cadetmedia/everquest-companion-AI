import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseInventoryDump } from '../src/main/outputs/inventoryParse'
import { carryAll } from '../src/shared/carryAll'
import { mergeStorageSnapshots } from '../src/shared/outputs/storageSnapshots'
import type { QuestData, PoskyData, QuestEntry } from '../src/shared/types'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { addBeastlord } from '../src/shared/quests/epicRoutes'
import { inventoryView } from '../src/shared/quests/questInventoryView'
import { inventoryHoldings, inventoryQuestIndex, rankInventory, type Marks, type RankOptions } from '../src/shared/quests/questInventory'
import { navGo, navBack, navForward, sanitizeRoute } from '../src/renderer/src/features/quests/questHistory'

const json = (name: string): unknown => JSON.parse(readFileSync('src/renderer/src/data/eqlegends/' + name + '.json', 'utf8'))
const { quests } = json('quests') as QuestData
const pack = addBeastlord({ quests, ...loadQuestPack({ quests, details: json('questDetails'), items: json('questItems'), npcs: json('questNpcs') }) })
const full = inventoryQuestIndex(pack, (json('posky') as PoskyData).quests, 'kunark')
const mark: Marks = { quest: true, quests: [], questFlag: true, recipes: 0, noTrade: false, lore: false }
const opts = { level: 57, ready: true, fresh: true }
const dump = (rows: string) => parseInventoryDump('Location\tName\tID\tCount\tSlots\n' + rows + '\n')
const one = (name: string, slot = 'General 1') => inventoryHoldings(carryAll(dump(slot+'\t'+name+'\t100\t1\t0')).rows)
const q = (name: string, level?: number, eraTag = 'Classic'): QuestEntry => ({ name, page: name, minLevel: level, eraTag, requiredItems: ['Pebble'] })
const low = q('Starter', 10)
const later = q('Future', 50, 'Velious')
function run(quests: QuestEntry[], flags: Partial<Marks> = {}, settings: Partial<RankOptions> = {}, slot = 'General 1') {
  const i = inventoryQuestIndex({ quests, details: {}, npcs: {}, items: {} }, [], 'kunark')
  return rankInventory(one('Pebble',slot), i, { Pebble: { ...mark, ...flags } }, { ...opts, ...settings })[0]
}

test('raw slots survive, stacks aggregate, and the Hoard, depot, key ring and bank stay separate', () => {
  const d = dump(['General 1\tBackpack\t1\t1\t8','General 1-Slot3\tImmortals\t2\t1\t0',
    'Bank2\tImmortals\t2\t2\t0','Hoard 3\tImmortals\t2\t1\t0','SharedBank1\tImmortals\t2\t1\t0',
    'Personal-Depot2\tImmortals\t2\t3\t0','KeyRing\tName\tID','Equipment\tImmortals\t2'].join('\n'))
  const r = rankInventory(inventoryHoldings(carryAll(d).rows), full, {}, opts).find(x=>x.name==='Immortals')!
  assert.equal(r.tier, 'Epic')
  assert.equal(r.count,9)
  assert.deepEqual(r.locations.map(l=>l.place).sort(),['Bags','Bank','Dragon’s Hoard','Key ring','Shared Bank','Tradeskill Depot'])
  assert.ok(r.locations.some(l=>l.slot==='General 1-Slot3'))
})

test('a field dump never counts the old bank twice, and a subsequent empty bank clears it', () => {
  const old = mergeStorageSnapshots(undefined, dump('Bank2\tPebble\t10\t5\t0'), 10)
  const field = dump('General 1\tPebble\t10\t1\t0')
  const snapshots = mergeStorageSnapshots(old,field,20)
  const h = inventoryHoldings(carryAll(field).rows,snapshots,20)
  const index = inventoryQuestIndex({quests:[low],items:{},details:{},npcs:{}}, [], 'kunark')
  const [row] = rankInventory(h,index,{ Pebble:mark },opts)
  assert.equal(row.count,1)
  assert.equal(row.locations[1].older,10)
  assert.equal(row.tier,'Review')
  const empty = dump('Bank2\tEmpty\t0\t0\t0')
  assert.equal(inventoryHoldings(carryAll(empty).rows,mergeStorageSnapshots(snapshots,empty,30),30).length,0)
})

test('explicit tags without guides are kept, ordinary items are excluded, and guide-only matches still appear', () => {
  const items = [...one('Mystery'),...one('Ordinary'),...one('Immortals')]
  const list = rankInventory(items, full, { Mystery:mark, Ordinary:{ ...mark, quest:false,questFlag:undefined } },opts)
  assert.deepEqual(list.map(r=>[r.name,r.tier]),[['Immortals','Epic'],['Mystery','Review']])
})

test('all 16 epic routes are protected, including the new Beastlord path', () => {
  const pages = new Set([...full.byItem.values()].flatMap(x => [...x.values()].filter(v=>v.epic).map(v=>v.page)))
  assert.equal(pages.size,16)
  for (const name of ['Robe of the Lost Circle +3', 'Ancient War Commendation','Fiery Avenger','Celestial Fists']) {
    assert.equal(rankInventory(one(name),full,{},opts)[0]?.tier,'Epic',name)
  }
})

test('Magician focus item components inherit the epic even through a low-level quest', () => {
  for (const name of ['Cyclops Toes','Gargoyle Eye']) {
    const [r] = rankInventory(one(name),full,{[name]:mark},opts)
    assert.equal(r.tier,'Epic')
    assert.ok(r.uses.some(u=>u.title==='Magician Epic Quest' && u.via))
  }
})
test('Sky is high and the highest current quest outweighs low and future alternatives', () => {
  assert.equal(rankInventory(one('Wind Rune Meda'),full,{},opts)[0].tier,'High')
  assert.equal(run([later,low,q('Difficult',45)]).tier,'High')
  assert.equal(run([low,q('Midgame',35)]).tier,'Useful')
  assert.equal(run([low,later]).tier,'Review')
})
test('later-only and outgrown uses qualify with a fresh export, Kunark remains in era', () => {
  assert.equal(run([later]).tier,'Cleanup')
  assert.equal(run([q('Current',50,'Kunark')]).tier,'High')
  assert.equal(run([low]).tier,'Cleanup')
  assert.equal(run([low],{},{level:29}).tier,'Review')
  assert.equal(run([low],{},{level:undefined}).tier,'Review')
  assert.equal(run([low],{},{fresh:false}).tier,'Review')
  assert.equal(run([later],{},{ready:false}).tier,'Review')
})
test('uncertain, worn, crafting, collectible, variant and personally selected items are protected', () => {
  for (const f of [{recipes:1},{noTrade:true},{equipment:true as const},{lore:true},{quests:['Unknown quest']}]) {
    assert.equal(run([low],f).tier,'Review')
  }
  assert.equal(run([q('No level')]).tier,'Review')
  assert.equal(run([low],{},{},'Head').tier,'Review')
  assert.equal(run([low],{},{progress:{plan:['Starter'],pins:[]}}).tier,'High')
  assert.equal(run([low],{},{progress:{plan:[],pins:['Starter']}}).tier,'High')
})
test('opening a guide and going back restores the item filters', () => {
  const route = sanitizeRoute({kind:'inventory'})
  assert.equal(route.kind,'inventory')
  const here = {scroll:150,pageState:{qiSearch:'robe'}}
  const nav = navGo({route,back:[],fwd:[]},{kind:'quest',page:'Monk Epic Quest'},here)
  const back = navBack(nav,{scroll:0,pageState:{}})!
  assert.deepEqual(back.restore,{...here,route})
  assert.equal(navForward(back.nav,here)?.nav.route.kind,'quest')
})

test('separate item upgrades and alternate Hoard sections keep their exact locations', () => {
  const items = dump("General 1\tImmortals +1\t3\t1\t0\nDragon's Hoard\tName\tID\tCount\tSlots\nSlot 5\tImmortals +2\t3\t1\t0")
  const list = rankInventory(inventoryHoldings(carryAll(items).rows),full,{},opts)
  assert.equal(list.length,2)
  assert.equal(list[1].locations[0].place,'Dragon’s Hoard')
  assert.equal(list[1].base,'Immortals')
  assert.equal(list[1].name,'Immortals +2')
})
test('unknown storage and missing database facts never produce a discard recommendation', () => {
  const idx = inventoryQuestIndex({quests:[low],details:{},items:{},npcs:{}}, [], 'kunark')
  assert.equal(rankInventory(one('Pebble'),idx,{},opts)[0].tier,'Review')
  assert.equal(run([low],{},{},'Mystery 2').tier,'Review')
})

test('tier counts reflect the other filters and never hide unknown item warnings', () => {
  const holdings = [...one('Mystery', 'Bank2'), ...one('Immortals', 'Bank3'), ...one('Unlisted sample')]
  const marks = { Mystery: mark, Immortals: mark }
  const rows = rankInventory(holdings, full, marks, opts)
  const state = { qiPlace: 'Bank', qiTier: 'Epic', qiFlag: true }
  const result = inventoryView(rows, holdings, marks, state)
  assert.deepEqual(result.filtered.map(row => row.name), ['Immortals'])
  assert.equal(result.counts.get(''), 2)
  assert.equal(result.counts.get('Review'), 1)
  assert.deepEqual(result.unknown.map(row => row.name), ['Unlisted sample'])
  const search = inventoryView(rows, holdings, marks, { ...state, qiSearch: ' BANK2 ' })
  assert.equal(search.filtered.length, 0)
  assert.equal(search.counts.get(''), 1)
  assert.equal(search.counts.get('Review'), 1)
})
