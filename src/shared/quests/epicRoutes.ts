// Legends, Rulers of Kunark. Roster: everquestlegends.com/news/eql-kunark-epics.
// Keep the player's quest keys and the original scraped files intact across refreshes.
import type { QuestEntry } from '../types'
import type { ClassAbbr } from '../classCombo'
import type { QuestDetail, QuestItemIndex, QuestNpcIndex, QuestStep } from './types'

export const EPICS: readonly [ClassAbbr, string, string][] = [
  ['BRD', 'Bard', 'Singing Short Sword'],
  ['BST', 'Beastlord', 'Claw of the Savage Spirit'],
  ['BER', 'Berserker', 'Kerasian Axe of Ire'],
  ['CLR', 'Cleric', 'Water Sprinkler of Nem Ankh'],
  ['DRU', 'Druid', "Nature Walker's Scimitar"],
  ['ENC', 'Enchanter', 'Staff of the Serpent'],
  ['MAG', 'Magician', 'Orb of Mastery'],
  ['MNK', 'Monk', 'Celestial Fists'],
  ['NEC', 'Necromancer', 'Scythe of the Shadowed Soul'],
  ['PAL', 'Paladin', 'Fiery Defender'],
  ['RNG', 'Ranger', 'Swiftwind & Earthcaller'],
  ['ROG', 'Rogue', 'Ragebringer'],
  ['SHD', 'Shadow Knight', "Innoruuk's Curse"],
  ['SHM', 'Shaman', 'Spear of Fate'],
  ['WAR', 'Warrior', 'Jagged Blade of War · Blade of Strategy & Blade of Tactics'],
  ['WIZ', 'Wizard', 'Staff of the Four']
]

// Adapted from eqlwiki contributors, Beastlord Epic Quest, revision 205862 (CC BY-SA 4.0).
// scripts/sources/cache/quests/page-73708.wikitext has no quest infobox. Never invent a
// loot name for an unnamed bag, image or spirit. These actions can be ticked by hand.
const beastPage = 'Beastlord Epic Quest'
const dumu = 'Elder Animist Dumu'
const field = 'Field of Bone'
const paqas = 'Weapons Master Paqas'
const bb = 'Butcherblock Mountains'
const seal = 'Official Seal of the Khati Sha'
const war = 'Khati Sha Seal of War'
const claw = 'Jagged Claw of Rending'
const reward = 'Claw of the Savage Spirit'
const totems = [
  ['Gorilla', 'Scout Vyrak', 'Emerald Jungle', 248, 4204, 'The spirit is south at -568, 4053.'],
  ['Ice Bear', 'Scout Saoirse', 'Permafrost', -231, -26, 'Find The Icebound Spirit in the ice giant fortress. If Saoirse refuses the totem, zone out and return.'],
  ['Spider', 'Scout Noglak', 'The Feerrott', 367, -2439, 'Look north at 1104, -2828.'],
  ['Wolf', 'Scout Rauntiq', 'Lesser Faydark', 192, -1894, 'Look south at -267, -1649.'],
  ['Watcher', 'Scout Skogsra', 'Stonebrunt Mountains', 3642, -3532, 'Bring a bat wing and levitate before the trigger. The spirit appears above the waterfall.'],
  ['Alligator', 'Scout ODyer', 'Swamp of No Hope', -3654, 2324, 'Look northeast at -2900, 2187. Magic resistance helps against Death Roll.']
] as const

type BeastStep = QuestStep & { zone: string }

function beastRoute(): BeastStep[] {
  const steps: BeastStep[] = []
  let part = 'The first seal'
  function add(id: string, kind: QuestStep['kind'], zone: string, extra: Omit<QuestStep, 'part' | 'kind' | 'zone' | 'id' | 'order'>): void {
    steps.push({ id: 'bst-' + id, order: steps.length, part, kind, zone, ...extra })
  }
  add('commendation', 'kill', "Karnor's Castle", { text: 'Loot the Ancient War Commendation from the Skeletal Warlord.',
    npc: 'Skeletal Warlord', receives: ['Ancient War Commendation']
  })
  add('seal', 'give', field, { text: 'Hail Dumu on the northern island, say “what beast” and hand in the commendation. Keep the seal and Carved Wooden Chest.',
    npc: dumu, gives: [{ item: 'Ancient War Commendation' }], receives: [seal]
  })
  part = 'The six spirits'
  for (const [animal, npc, zone, y, x, note] of totems) {
    // The same seal circulates. Treating it as six consumable inputs would count it six times.
    add(animal, 'other', zone, { text: `Give the seal to ${npc} (${y}, ${x}), kill the spirit and return its totem to the scout. Keep the returned seal.`,
      npc, loc: { y, x }, receives: ['Wrapped ' + animal + ' Totem'], note, role: 'action'
    })
  }
  add('chest', 'craft', field, { text: 'Combine the six wrapped totems in the Carved Wooden Chest. Return to Dumu with the result.',
    container: 'Carved Wooden Chest', needs: totems.map(([a]) => ({ item: 'Wrapped ' + a + ' Totem' }))
  })
  part = 'The six images'
  add('images', 'other', 'Timorous Deep', { text: 'Take the next seal from Dumu to Scout Sihmoj on the southwest islands. Trigger the six images, loot all six, combine in the bag and return it to the scout.', npc: 'Scout Sihmoj', loc: { y: -8974, x: 2978 }, role: 'action' })
  add('note', 'other', field, { text: 'Return to Dumu with the completed bag and take his note.', npc: dumu, role: 'action' })
  part = 'The armory'
  add('receipt', 'other', 'Cabilis', { text: 'Exchange the note with Librarian Zimor near the Shadow Knight guild for a receipt.', npc: 'Librarian Zimor', loc: { y: 973, x: 298 }, role: 'action' })
  add('box', 'other', bb, { text: 'Give the receipt to Weapons Master Paqas near Greater Faydark. Keep the collection box.', npc: paqas, role: 'action' })
  add('gems', 'kill', "Trakanon's Teeth", { text: 'Collect two Gems of the Void from spectral champions or commanders.', npc: 'Spectral Champion', receives: ['Gem of the Void'] })
  add('padding', 'kill', 'Old Sebilis', { text: 'Loot fungal padding from myconids.', npc: 'Myconids', receives: ['Chunk of Dense Fungal Padding'] })
  add('shard', 'kill', 'City of Mist', { text: 'Loot a Skyiron Shard from a Mighty Golem.', npc: 'Mighty Golem', receives: ['Skyiron Shard'] })
  add('claws', 'craft', bb, { text: 'Combine all four pieces in the collection box. Give the combined box to Paqas for two Jagged Claws of Rending.',
    needs: [{ item: 'Gem of the Void', count: 2 }, { item: 'Chunk of Dense Fungal Padding' }, { item: 'Skyiron Shard' }],
    warn: 'Do not hand Paqas the loose components.'
  })
  part = 'Draz Nurakk'
  add('war', 'give', field, { text: 'Hand Dumu both claws. He returns them with the seal of war and a final box.',
    npc: dumu, gives: [{ item: claw, count: 2 }], receives: [war]
  })
  add('draz', 'kill', 'Kaesora', { text: 'Give the seal of war to Scout Zydox in eastern Kaesora. Defeat Draz Nurakk with both bane claws and loot his head.',
    npc: 'Draz Nurakk', receives: ["Draz Nurakk's Head"], warn: 'Ordinary melee attacks do not harm Draz.'
  })
  add('final', 'craft', field, { text: 'Combine the head, seal of war and both claws in the final box. Use both returned claws.',
    needs: [{ item: "Draz Nurakk's Head" }, { item: war }]
  })
  add('reward', 'give', field, { text: 'Give the sealed final box to Elder Animist Dumu for the Claw of the Savage Spirit.',
    npc: dumu, receives: [reward]
  })
  return steps
}

interface Catalog {
  quests: readonly QuestEntry[]
  details: Record<string, QuestDetail>
  items: QuestItemIndex
  npcs: QuestNpcIndex
}

function indexBeastRewards(items: QuestItemIndex, s: BeastStep): void {
  for (const name of s.receives ?? []) {
    const info = items[name] ?? { sources: [] }
    const from = s.kind === 'kill' && s.npc ? [s.npc] : []
    if (name === 'Gem of the Void') from.push('Spectral Commander')
    const sources = from.filter(m => !info.sources.some(r => r.from === m)).map(m => ({ kind: 'dropped' as const, from: m, zone: s.zone }))
    items[name] = { ...info, sources: [...sources, ...info.sources], usedBy: [...new Set([...(info.usedBy ?? []), beastPage])] }
  }
}

export function addBeastlord(data: Catalog): Catalog {
  if (data.details[beastPage]?.steps?.length && data.quests.some(q => q.page === beastPage)) return data
  const steps = beastRoute()
  const requiredItems = [...new Set([claw, ...steps.flatMap(s => s.receives ?? [])])].filter(i => i !== reward)
  const entry: QuestEntry = {
    name: beastPage, page: beastPage, giver: dumu, startZone: field, classes: ['Beastlord'],
    requiredItems, rewards: [{ name: reward }], relatedZones: [...new Set(steps.map(s => s.zone))],
    relatedNpcs: [...new Set(steps.flatMap(s => s.npc ? [s.npc] : []))]
  }
  const detail: QuestDetail = { pageId: 73708, pageRev: 205862, epic: true, steps, stepsFrom: 'checklist', giverLoc: { y: 3303, x: 2057, z: -155 } }
  const items = { ...data.items }
  const npcs = { ...data.npcs }
  for (const s of steps) {
    if (s.npc) npcs[s.npc] = { zones: [s.zone], ...npcs[s.npc], ...(s.loc ? { loc: s.loc } : {}) }
    indexBeastRewards(items, s)
  }
  npcs[dumu] = { ...npcs[dumu], loc: detail.giverLoc }
  npcs[paqas] = { ...npcs[paqas], loc: { y: -1153, x: -1946 } }
  return { items, npcs, quests: [...data.quests.filter(q => q.page !== beastPage), entry], details: { ...data.details, [beastPage]: detail } }
}
