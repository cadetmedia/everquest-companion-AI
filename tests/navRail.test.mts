// navRail.test.mts - the left menu's beta marks and its icon rail (owner, 2026-12-02: "mark quests
// and the new collections tabs with the (beta) next to them on the side panel"; "also make the
// sidebar colapsable to the icons with over text"; src/shared/navRail.ts). The naming, width and
// fold rules, then source pins for the wiring a unit test cannot draw. The rendered menu is
// tests/e2e/nav-rail.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  BETA_WORD,
  NAV_RAIL_DEFAULT,
  NAV_RAIL_KEY,
  RAIL_PAD,
  RAIL_SCROLLBAR,
  navRailWidth,
  navRowName,
  navRowTip,
  railHeading,
  railToggleLabel
} from '../src/shared/navRail'
import { NAV_TEXT_STEPS, navMenuMetrics } from '../src/shared/navMenu'

const src = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const NAV = src('../src/renderer/src/components/NavDrawer.tsx')
const ROWS = src('../src/renderer/src/components/NavRows.tsx')
const TOGGLE = src('../src/renderer/src/components/NavRailToggle.tsx')
const VIEWS = src('../src/renderer/src/appViews.ts')

/** The views `BETA_VIEWS` lists, read out of the source (appViews.ts is renderer code). */
function betaViews(): string[] {
  const m = /export const BETA_VIEWS: readonly View\[\] = \[([^\]]*)\]/.exec(VIEWS)
  assert.ok(m, 'BETA_VIEWS is one array literal')
  return [...(m[1] ?? '').matchAll(/'(\w+)'/g)].map((x) => x[1] ?? '')
}

test('a beta row is named "Quests, beta" and reads "Quests (beta)"; any other row is its name', () => {
  assert.equal(BETA_WORD, 'beta')
  assert.equal(navRowName('Quests', true), 'Quests, beta')
  assert.equal(navRowTip('Collections', true), 'Collections (beta)')
  assert.equal(navRowName('Maps', false), 'Maps')
  assert.equal(navRowTip('Maps', false), 'Maps')
})

test('Quests, Collections and Pets are the beta tabs; Gear and Spells stay unmarked (owner, 2026-11-28; Pets 2026-12-04)', () => {
  assert.deepEqual(betaViews(), ['quests', 'collections', 'pets', 'chat'])
  // "everything's beta lol": the 2026-11-28 removal still holds for the two it named.
  assert.ok(!betaViews().includes('gear') && !betaViews().includes('spells'))
})

test('the mark is data: the row reads BETA_VIEWS, and the tab names stay plain', () => {
  assert.match(ROWS, /const beta = isBetaView\(row\.view\)/)
  assert.match(ROWS, /aria-label=\{navRowName\(label, beta\)\}/)
  for (const file of [NAV, ROWS]) {
    assert.doesNotMatch(file, />\s*\(beta\)\s*<|'Quests \(beta\)'|'Collections \(beta\)'/, 'no hand-written mark in the drawer')
  }
  // VIEW_LABELS is also every drill's "Back to ..." and the other lists that name a tab.
  assert.match(VIEWS, /^\s*quests: 'Quests',$/m)
  assert.match(VIEWS, /^\s*collections: 'Collections',$/m)
})

test('the mark is quiet and gives way before the name does', () => {
  const sx = src('../src/renderer/src/components/navSx.ts')
  const name = sx.slice(sx.indexOf('BETA_NAME_SX'), sx.indexOf('BETA_MARK_SX'))
  assert.match(name, /whiteSpace: 'nowrap', flexShrink: 0/)
  const mark = sx.slice(sx.indexOf('export const BETA_MARK_SX'), sx.indexOf('NAV_GROUP_INDENT'))
  assert.match(mark, /fontSize: '0\.75em'/)
  assert.match(mark, /color: 'text\.disabled'/)
  assert.match(mark, /flexShrink: 1/)
})

// ---- the icon rail ------------------------------------------------------------------------------

test('the rail is remembered per install, and a fresh install starts expanded', () => {
  assert.equal(NAV_RAIL_KEY, 'eq.nav.rail')
  assert.equal(NAV_RAIL_DEFAULT, false)
  // Renderer localStorage through useBoolPref, like the folds: no IPC, no store field.
  assert.match(NAV, /useBoolPref\(NAV_RAIL_KEY, NAV_RAIL_DEFAULT\)/)
  assert.doesNotMatch(NAV + ROWS, /window\.eq\./)
})

test('the rail is the icon, a pad and a thin gutter each side, at every text size', () => {
  for (const textPx of NAV_TEXT_STEPS) {
    const { iconPx } = navMenuMetrics(textPx, 28)
    assert.equal(navRailWidth(iconPx), iconPx + 2 * (RAIL_PAD + RAIL_SCROLLBAR))
    assert.ok(navRailWidth(iconPx) < 70, 'a rail, not a narrower menu')
  }
  assert.match(NAV, /const width = rail \? navRailWidth\(menu\.iconPx\) : DRAWER_WIDTH/)
  // The gutter on both edges is what keeps the icons centred when the rail scrolls.
  const sx = src('../src/renderer/src/components/navSx.ts')
  assert.match(sx, /scrollbarGutter: 'stable both-edges'/)
  assert.match(sx, /'&::-webkit-scrollbar': \{ width: RAIL_SCROLLBAR \}/)
  assert.doesNotMatch(sx, /scrollbarWidth|scrollbarColor/, 'the standard props would switch off the themed bar')
})

test('an open group is a divider over its icons; a folded one is a single "more" mark', () => {
  assert.deepEqual(railHeading('Research', true, true), {
    mark: 'divider',
    showRows: true,
    selected: false,
    tip: 'Research (click to fold)'
  })
  assert.deepEqual(railHeading('Config', false, false), {
    mark: 'more',
    showRows: false,
    selected: false,
    tip: 'Config: folded, click to show'
  })
  // Like the expanded heading: a folded group says so while its hidden row is on screen.
  assert.equal(railHeading('Config', false, true).selected, true)
})

test('the rail reads the same fold the expanded menu writes, and never writes it by itself', () => {
  assert.match(NAV, /foldKey=\{groupOpenKey\(group\.id\)\}/)
  assert.match(ROWS, /const \[open, setOpen\] = useBoolPref\(foldKey, true\)/)
  // The only writer is the heading's own press, in either mode.
  assert.equal((ROWS.match(/setOpen\(/g) ?? []).length, 1)
  assert.match(ROWS, /onToggle=\{\(\) => setOpen\(!open\)\}/)
})

test('the collapse button says what a press does, and the nav keeps its names', () => {
  assert.equal(railToggleLabel(false), 'Collapse menu to icons')
  assert.equal(railToggleLabel(true), 'Expand menu')
  assert.match(TOGGLE, /aria-expanded=\{!rail\}/)
  assert.match(TOGGLE, /aria-controls=\{NAV_ID\}/)
  assert.match(NAV, /<Box component="nav" id=\{NAV_ID\} aria-label="Main menu"/)
  // The feedback link and every heading carry an explicit name, so the rail drops only text.
  assert.match(NAV, /aria-label=\{FEEDBACK_LABEL\}/)
  assert.match(ROWS, /'aria-label': group\.heading/)
})

test('the collapse button takes no sidebar row: it sits in the title bar, out of the drag region', () => {
  // Owner, 2026-12-02: "is there a way it doesn't have to take up an entire row itself?"
  const bar = src('../src/renderer/src/components/TitleBar.tsx')
  assert.ok(bar.indexOf('<NavRailToggle />') > 0 && bar.indexOf('<NavRailToggle />') < bar.indexOf('EQ Companion Quest Edition'), 'left of the app name')
  assert.match(TOGGLE, /data-no-drag/)
  assert.match(TOGGLE, /WebkitAppRegion: 'no-drag'/)
  assert.match(TOGGLE, /useBoolPref\(NAV_RAIL_KEY, NAV_RAIL_DEFAULT\)/)
  assert.doesNotMatch(NAV, /nav-rail-toggle|RailHead/, 'no button left in the drawer')
})

test('rail hover text is the app Tooltip, quick, and the same wrapper in both modes', () => {
  assert.match(ROWS, /import \{ Tooltip \} from '\.\.\/lib\/Tooltip'/)
  assert.match(ROWS, /title=\{rail \? title : ''\} placement="right"/)
  const delay = /const RAIL_TIP_DELAY_MS = (\d+)/.exec(ROWS)
  assert.ok(delay && Number(delay[1]) <= 100, 'the rail is useless if its names are slow')
})

test('every row has its own icon to collapse to', () => {
  const icons = [...NAV.matchAll(/view: '(\w+)', icon: <(\w+) \/>/g), ...NAV.matchAll(/view: '(\w+)',\s*icon: <(\w+) \/>/g)]
  const byView = new Map(icons.map((m) => [m[1], m[2]]))
  assert.ok(byView.size >= 25, `found ${String(byView.size)} rows`)
  const used = [...byView.values(), 'GitHubIcon']
  assert.equal(new Set(used).size, used.length, 'no two rows share an icon')
})
