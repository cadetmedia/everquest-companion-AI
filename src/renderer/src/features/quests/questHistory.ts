// quests/questHistory.ts — the Quests tab's own Back / Forward between quest pages and the plan
// (requirements: "a Back button to return to the last quest"). Pure, node-testable. The mockup's
// rule: opening a page from a quest page or the plan remembers where you were; opening one from the
// list starts a fresh trail; the list itself keeps no trail.

/** Where the tab is. */
export type QuestRoute = { kind: 'browse' } | { kind: 'quest'; page: string } | { kind: 'plan' } | { kind: 'inventory' }

/** A page left behind: its route, its scroll, and the page's own state (open nodes, view mode). */
export interface QuestSnapshot {
  route: QuestRoute
  scroll: number
  pageState: Readonly<Record<string, unknown>>
}

export interface QuestNav {
  route: QuestRoute
  back: QuestSnapshot[]
  fwd: QuestSnapshot[]
}

export const BROWSE: QuestRoute = { kind: 'browse' }

/** How deep a trail may get; the oldest falls off. */
export const MAX_TRAIL = 30

export function sameRoute(a: QuestRoute, b: QuestRoute): boolean {
  return a.kind === b.kind && (a.kind !== 'quest' || (b.kind === 'quest' && a.page === b.page))
}

const capped = (list: QuestSnapshot[]): QuestSnapshot[] => (list.length > MAX_TRAIL ? list.slice(list.length - MAX_TRAIL) : list)

/** Open `to` from where `nav` stands; `here` is the page being left (its scroll and state). */
export function navGo(nav: QuestNav, to: QuestRoute, here: Omit<QuestSnapshot, 'route'>): QuestNav {
  if (sameRoute(nav.route, to)) return nav
  if (to.kind === 'browse') return { route: to, back: [], fwd: [] }
  if (nav.route.kind === 'browse') return { route: to, back: [], fwd: [] }
  return { route: to, back: capped([...nav.back, { route: nav.route, ...here }]), fwd: [] }
}

/**
 * A link from another tab opens `to` on a fresh trail: the session keeps the page last seen in this
 * tab, and pushing it would send Back (mouse, Alt+Left) there instead of to the tab the link came from.
 */
export function navArrive(nav: QuestNav, to: QuestRoute): QuestNav {
  if (sameRoute(nav.route, to) && nav.back.length === 0 && nav.fwd.length === 0) return nav
  return { route: to, back: [], fwd: [] }
}

/** Step back; null when there is nowhere to go. `restore` is the snapshot to put on screen. */
export function navBack(nav: QuestNav, here: Omit<QuestSnapshot, 'route'>): { nav: QuestNav; restore: QuestSnapshot } | null {
  const restore = nav.back[nav.back.length - 1]
  if (restore === undefined) return null
  return { restore, nav: { route: restore.route, back: nav.back.slice(0, -1), fwd: [...nav.fwd, { route: nav.route, ...here }] } }
}

/** Step forward; null when there is nowhere to go. */
export function navForward(nav: QuestNav, here: Omit<QuestSnapshot, 'route'>): { nav: QuestNav; restore: QuestSnapshot } | null {
  const restore = nav.fwd[nav.fwd.length - 1]
  if (restore === undefined) return null
  return { restore, nav: { route: restore.route, fwd: nav.fwd.slice(0, -1), back: [...nav.back, { route: nav.route, ...here }] } }
}

/** A stored route read back: anything malformed is the list. */
export function sanitizeRoute(raw: unknown): QuestRoute {
  if (raw === null || typeof raw !== 'object') return BROWSE
  const r = raw as Record<string, unknown>
  if (r.kind === 'quest' && typeof r.page === 'string' && r.page !== '') return { kind: 'quest', page: r.page }
  if (r.kind === 'inventory') return { kind: 'inventory' }
  if (r.kind === 'plan') return { kind: 'plan' }
  return BROWSE
}
