import { tiers, type Holding, type Ranked, type Marks } from './questInventory'

// Counts respond to the search, storage and tag filters, before a single tier is selected.
export function inventoryView(rows: readonly Ranked[], holdings: readonly Holding[], marks: Record<string, Marks>, state: Readonly<Record<string, unknown>>) {
  const places = [...new Set(holdings.flatMap(h => h.locations.map(l => l.place)))].sort()
  const read = (k: string) => typeof state[k] === 'string' ? state[k] : ''
  const search = read('qiSearch')
  const place = places.includes(read('qiPlace')) ? read('qiPlace') : ''
  const tier = tiers.find(t => t === read('qiTier')) ?? ''
  const flag = state.qiFlag === true
  const needle = search.trim().toLowerCase()
  const list = rows.filter(r => (!flag || r.flagged) && (!place || r.locations.some(l => l.place === place)) &&
    (!needle || [r.name, r.reason, ...r.uses.flatMap(u => [u.title, u.zone, u.era, u.via]),
      ...r.locations.flatMap(l => [l.place, l.slot])].join(' ').toLowerCase().includes(needle)))
  const filtered = list.filter(r => !tier || r.tier === tier)
  const listed = new Set(rows.map(r => r.name))
  const unknown = holdings.filter(h => !Object.prototype.hasOwnProperty.call(marks,h.base) && !listed.has(h.name))
  const earlier = rows.filter(r => r.locations.some(l => l.older !== undefined)).length
  const missing = ['Bank', 'Dragon’s Hoard', 'Tradeskill Depot'].filter(s => !holdings.some(h => h.locations.some(l => l.place === s && l.older === undefined)))
  const counts = new Map<string, number>([['', list.length]])
  for (const row of list) counts.set(row.tier, (counts.get(row.tier) ?? 0) + 1)
  return { places, search, place, tier, flag, counts, filtered, unknown, earlier, missing }
}
