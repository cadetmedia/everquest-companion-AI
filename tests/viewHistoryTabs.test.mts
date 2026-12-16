// EVERY TAB A LINK CAN LEAVE PUTS ITSELF BACK (owner, 2026-12-05: "It should remember when i go back
// where i came from always right?"; requirements/back-navigation.md). The mechanism is one
// (lib/viewHistory.ts, lib/useViewHistory.ts); this pins that each tab still uses it for what it
// shows, so a refactor that swaps a `useHistoryState` back to `useState` turns this red instead of
// quietly losing the owner's search again. The round trip itself is driven in e2e for Factions
// (the owner's walk) and Mobs (tests/e2e/quests-crosslinks.e2e.mts); the hand-over rules are
// tests/viewHistory.test.mts.
//
// It reads the renderer's source: every `useHistoryState`, `useHistoryScroll`, `useViewPart` and
// `useRestored` call names its view and its part as string literals, by design (one line per piece).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const RENDERER = join(ROOT, 'src', 'renderer', 'src')

/** Comments are prose about the calls, not calls. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

interface Call {
  hook: string
  view: string
  part: string
  file: string
}

function sources(): [string, string][] {
  const files = readdirSync(RENDERER, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  return files.map((f) => [relative(ROOT, join(RENDERER, f)).split(sep).join('/'), code(readFileSync(join(RENDERER, f), 'utf8'))])
}

function calls(): Call[] {
  const out: Call[] = []
  const re = /\b(useHistoryState|useFilterState|useHistoryScroll|useViewPart|useRestored)\s*(?:<[^>()]*(?:<[^>]*>[^>()]*)*>)?\(\s*'(\w+)',\s*'(\w+)'/g
  // the gear area's stored fields name their tab last: useRemembered('eq.gear.search', sanitize, 'gear')
  const remembered = /\b(useRemembered(?:Search)?)\s*(?:<[^>()]*(?:<[^>]*>[^>()]*)*>)?\(\s*'([\w.]+)'[^;]*?,\s*'(\w+)'\s*\)/g
  for (const [file, text] of sources()) {
    for (const m of text.matchAll(re)) out.push({ hook: m[1] ?? '', view: m[2] ?? '', part: m[3] ?? '', file })
    for (const m of text.matchAll(remembered)) out.push({ hook: m[1] ?? '', view: m[3] ?? '', part: m[2] ?? '', file })
  }
  return out
}

/** What each tab puts back on Back / Forward (and, for its filters, on every arrival). Tabs with
 *  nothing to restore are listed in BRANCH_NOTES "Back and Forward" with the reason. */
const EXPECTED: Record<string, readonly string[]> = {
  // the owner's tab: the search, every switch, the open factions, where the list stood
  factions: ['classes', 'cleanOnly', 'coinOnly', 'expanded', 'favoritesOnly', 'hideMaxed', 'hideUntouched', 'planner', 'query', 'races', 'recentMinutes', 'recentOnly', 'repeatableOnly', 'rewardsOnly', 'scroll', 'slot', 'unlocksOnly', 'unlocksPending'],
  // the route, its trail, page state, scroll and paging; the side panel
  quests: ['panel', 'tab'],
  epics: ['class', 'filter', 'mode', 'query', 'targets', 'sections', 'hide', 'targetSearch', 'optional'],
  // the gear area's stored form, per Back step; the table's place
  gear: ['eq.gear.filters', 'eq.gear.search', 'eq.gear.sort', 'scroll'],
  wishlist: ['eq.wishlist.search'],
  planner: ['eq.planner.filters', 'eq.planner.item', 'eq.planner.open', 'eq.planner.search', 'hideCharged', 'ownedMode'],
  plan: ['eq.plan.reach', 'eq.plan.role', 'eq.plan.survivability'],
  character: ['eq.character.search'],
  mobs: ['drill', 'query'],
  // The era is the tab's Era chip since 2026-12-12: a remembered choice (lib/useEraFilter.ts), not a step of the history.
  loot: ['currencySearch', 'epicOnly', 'inventoryOnly', 'item', 'questOnly', 'scroll', 'search', 'section', 'zone'],
  spells: ['query', 'scroll', 'tier'],
  spell: ['name'],
  spellLines: ['find'],
  // the workbench's or the planner's place, and the screen itself (open workbench, plan, pick)
  tradeskills: ['return', 'screen'],
  maps: ['view', 'zone'],
  pets: ['filter'],
  collections: ['chapter', 'filter', 'query', 'scroll'],
  // the Achievements tab
  slayer: ['heights', 'opened', 'pickedOnly', 'query', 'scroll'],
  unlocks: ['focus', 'scroll'],
  combat: ['maxSegments', 'mode', 'segmentTab', 'showUnparsed', 'view', 'zoneSelection'],
  leveling: ['aaOpen', 'bestCategory', 'bestQuery', 'bestScoped', 'bestSimulate', 'bestSorts', 'bestTab', 'level', 'newQuery', 'section'],
  // Plane of Sky
  posky: ['favoritesOnly', 'hideNoItems', 'pageCap', 'query', 'tab'],
  // Raid Targets
  bosses: ['byLoadout', 'defeatedOnly', 'query', 'showHidden'],
  timers: ['query', 'scope'],
  bazaar: ['controls', 'pick', 'sort'],
  chat: ['hidden', 'mine', 'q', 'quick', 'source', 'who'],
  gaps: ['folded', 'open'],
  aa: ['maxLevel', 'open', 'query', 'scope', 'summarySort', 'tab'],
  buffs: ['conflictsOpen', 'query'],
  macros: ['libraryQuery', 'libraryTags', 'macro', 'spot'],
  alerts: ['query'],
  preferences: ['query']
}

test('each tab a link can leave keeps what it shows on the history entry', () => {
  const found = calls()
  const byView = new Map<string, Set<string>>()
  for (const c of found) {
    const parts = byView.get(c.view) ?? new Set<string>()
    parts.add(c.part)
    byView.set(c.view, parts)
  }
  for (const [view, parts] of Object.entries(EXPECTED)) {
    assert.deepEqual([...(byView.get(view) ?? [])].sort(), [...parts].sort(), `${view}: the parts Back puts back`)
  }
  assert.deepEqual([...byView.keys()].filter((v) => !(v in EXPECTED)).sort(), [], 'a tab that joined the history is listed here')
})

test('every part a tab reads back is also one a tab writes (no restore that can never fire)', () => {
  const found = calls()
  const writers = new Set(found.filter((c) => c.hook !== 'useRestored').map((c) => `${c.view}.${c.part}`))
  const dead = found.filter((c) => c.hook === 'useRestored' && !writers.has(`${c.view}.${c.part}`)).map((c) => `${c.file}: ${c.view}.${c.part}`)
  assert.deepEqual(dead, [])
})

test('the one-slot park it replaced is gone, and nothing notes a Back by hand', () => {
  const files = readdirSync(RENDERER, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  const left = files.filter((f) => /\b(parkReturn|takeReturn|noteBack)\(|lib\/navReturn/.test(code(readFileSync(join(RENDERER, f), 'utf8'))))
  assert.deepEqual(left, [])
})

test('the router stores each view as it is left and hands it back on Back and Forward', () => {
  const routing = code(readFileSync(join(RENDERER, 'appRouting.ts'), 'utf8'))
  assert.match(routing, /state: snapshotView\(v\)/, 'every entry carries the view as it was left')
  assert.match(routing, /arriveWith\(r\.to\.view, r\.to\.state \?\? null\)/, 'Back and Forward hand it over')
  assert.equal(routing.match(/arriveWith\(null, null\)/g)?.length, 2, 'a link and a manual tab switch hand nothing over')
})

test('every tab with a kept search or filter draws the one shared Clear filters button', () => {
  const filterViews = new Set(calls().filter((c) => c.hook === 'useFilterState' || c.hook.startsWith('useRemembered')).map((c) => c.view))
  // the Plan tab's stored fields are the plan's inputs, not filters: it draws no button
  filterViews.delete('plan')
  const buttons = new Set<string>()
  for (const [, text] of sources()) for (const m of text.matchAll(/<ClearFilters view="(\w+)"/g)) buttons.add(m[1] ?? '')
  assert.deepEqual([...buttons].sort(), [...filterViews].sort())
})
