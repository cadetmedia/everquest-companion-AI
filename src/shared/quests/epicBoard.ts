// Queries for the epic catalog, individual chapters and outstanding targets.
import type { Epic, EpicRow } from './epicTracker'

export type Selection = 'All' | 'My classes' | 'Starred' | 'In progress' | 'Ready'

interface EpicFilter {
  filter: Selection
  search: string
  mine: readonly string[]
  pins: readonly string[]
}

export function epicList(epics: readonly Epic[], { filter, search, mine, pins }: EpicFilter) {
  const needle = search.trim().toLowerCase()
  const starred = (e: Epic) => pins.includes(e.page)
  const list = epics.filter(e => {
    if (![e.reward,e.name,e.code].join(' ').toLowerCase().includes(needle)) return false
    if (filter === 'Starred') return starred(e)
    if (filter === 'My classes') return mine.includes(e.code)
    if (filter === 'Ready') return e.ready.length > 0
    if (filter === 'In progress') return e.done > 0 && !e.finished
    return true
  }).sort((a,b) => Number(starred(b)) - Number(starred(a)) || Number(mine.includes(b.code)) - Number(mine.includes(a.code)))
  return { list, completed: epics.filter(e => e.finished).length }
}

export function epicStepStatus(r: EpicRow, epics: readonly Epic[], next: boolean): string {
  if (r.done) {
    if (r.node.why === 'held') return 'Held'
    return r.node.why === 'parent' ? 'Inferred' : 'Done'
  }
  if (r.node.fetch) return 'Retrieve'
  if (r.node.state === 'ready' && epics.some(e => e.ready.includes(r))) return 'Ready'
  return next ? 'Next' : 'Open'
}

export function epicTargets(list: readonly Epic[], query: string, optional: boolean) {
  const needle = query.trim().toLowerCase()
  return list.flatMap(e => e.finished ? [] : e.sections.flatMap(s => s.rows.flatMap(r => {
    if (r.done || r.optional && !optional) return []
    return r.drops.flatMap(d => {
      const supply = r.supplies.find(x => x.name === d.item)
      if (supply && supply.have >= supply.need) return []
      const item = supply?.label ?? d.item
      if (![d.zone, d.mob, item, e.name, s.title].join(' ').toLowerCase().includes(needle)) return []
      return [{ e, d, item, supply, optional: r.optional }]
    })
  }))).sort((a,b) => a.d.zone.localeCompare(b.d.zone) || a.d.mob.localeCompare(b.d.mob))
}

export function epicStages(e: Epic, hide: boolean) {
  const current = e.sections.findIndex(s => e.next && s.rows.includes(e.next))
  const completed = e.sections.filter(s => s.total > 0 && s.total === s.done)
  // Leave the original section indexes intact when hiding completed steps.
  const sections = e.sections.map(s => ({ ...s, rows: hide ? s.rows.filter(r => !r.done) : s.rows }))
  return { current, completed, sections }
}
