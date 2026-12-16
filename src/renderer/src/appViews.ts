// The app's top-level view identity: the union the nav drawer, the content switch and the
// persisted "which tab was I on" key all agree on. Lives outside App.tsx so the nav drawer
// can import it without importing the app itself.

export type View =
  | 'overview'
  | 'combat'
  | 'mobs'
  | 'maps'
  | 'bosses'
  // ACHIEVEMENTS: everything the newest `/outputfile achievements` dump lists, grouped as the
  // game groups it, and for the kill counters where to go. The id is the one the tab was given
  // as the Slayer tab (2026-09-28), a day before it took in the other families; an id is not a
  // label (`bosses` is Raid Targets).
  | 'slayer'
  // UNLOCKS (2026-09-29): the three unlock families of the same dump (races, classes, deities)
  // as what each still needs, joined to the factions dump and the Sky quests.
  | 'unlocks'
  | 'posky'
  | 'epics'
  // QUESTS (plans/2026-12-01-quests.md): any wiki quest page, where to start, what to fetch.
  | 'quests'
  | 'alerts'
  | 'leveling'
  // SKILLS (fork #6, 2026-11-19): every skill the log has seen go up, at its newest level.
  | 'skills'
  // ALT. ADVANCEMENT (owner, 2026-11-25): the wiki's AA tables with the ranks the character holds.
  | 'aa'
  // TRADESKILLS (fork #6, 2026-11-20): one tile per tradeskill and a workbench with its wiki recipe
  // book. One view: Home or a workbench is the tab's own remembered state.
  | 'tradeskills'
  // COLLECTIONS (plans/2026-12-02-collections.md): the game's Collections book from the client's
  // files, each item marked with where the character holds it.
  | 'collections'
  // PETS (fork #18, 2026-12-04): the Pet Den. Your pets and what they wear (`/pet inventory check`),
  // and the best gear for them from your own storage.
  | 'pets'
  // MACROS (fork #11, 2026-11-20): the app's own macro library, sets, and what each character's
  // game file holds. Proof of concept: the game's files are read, never written.
  | 'macros'
  // OVERLAYS (owner, 2026-11-28: "I don't see the overlay as a tab/page in the sidebar under config
  // as a 2ndary location?"): a second home for the overlay on/off list and the overlay settings
  // already in the title bar's menu and in Preferences, drawn from the same components.
  | 'overlays'
  | 'loot'
  // BAZAAR (2026-10-06): what trade chat asked and offered per item, per day.
  | 'bazaar'
  // CHAT (owner, 2026-12-06, after upstream PR #42's idea): every chat message the log holds, searchable.
  | 'chat'
  // GAPS (2026-10-11): names the log mentions that the wiki data has no record of.
  | 'gaps'
  | 'planner'
  // The GEAR PLANNER's search surface (JOS-284) — the candidate index over every equippable item.
  // It was a top-level nav row of its own until JOS-324; it is now the FIRST TAB of the gear area
  // (see `GEAR_AREA_VIEWS` below) and its view id, route and every `gear-*` testid are unchanged.
  | 'gear'
  // The PROGRESSION PLAN (docs/plans/gear-progression-planner.md §4) — the gear area's second tab
  // and the only one that answers a question about the FUTURE: where should I be at each level
  // bracket, and what am I there for. Gear is the corpus, Exaltations is the socket board, the Wish
  // list is what you decided you want; this is the route that produces the wanting. It sits beside
  // Gear rather than beside Leveling on purpose — the Leveling tab is OBSERVED HISTORY and stays
  // that (plan §4), and everything this surface reads (the item index, the class pin, the era
  // toggle, the wish list it seeds) is already standing in the gear area.
  | 'plan'
  // The WISH LIST (JOS-324 shell, JOS-326 content) — the third face of the gear area: the items
  // you have decided you want, kept as a list rather than derived from a plan. It ships this
  // ticket as an honest placeholder panel and gains its content in JOS-326.
  | 'wishlist'
  // VOID MOTES (owner, 2026-11-19): where a Void-Touched Potential is best spent on what you wear.
  // A gear-area tab of its own, not a panel over the Gear tab's catalog.
  | 'voidMotes'
  // BEST IN SLOT (Malkil and the owner, 2026-11-24): the player's own S-to-F tier board and the sheet it picks.
  | 'bis'
  | 'buffs'
  | 'timers'
  // FACTION STANDINGS (the third graduated `/outputfile` kind, 2026-09-05) — the tab that draws
  // `ProgressState.factionStandings`.
  | 'factions'
  | 'preferences'
  // The CHARACTER SHEET (src/renderer/src/features/character/**) — the gear area's LAST TAB: what
  // you are wearing right now, read out of the newest `/outputfile inventory` dump, plus the
  // searchable ledger of everything else that dump lists. It was behind the old review gate from
  // JOS-45 until the owner released it in JOS-327; it is an ordinary member of both lists below now.
  | 'character'
  // THE SPELL DRILLDOWN (JOS-508) — the first member of this union that is NOT a tab.
  //
  // It has no nav row (components/NavDrawer.tsx `ROWS` is an explicit list and this is not in it)
  // and it is deliberately ABSENT from `KNOWN_VIEWS` below, which is the one thing making that
  // work: a view id the build cannot restore bounces to the default on launch, and a spell page
  // with no spell is exactly the thing nobody should be able to come back to. It is reached ONLY
  // by clicking a spell name — every one of them, through `lib/spellLink.tsx` — and left by Back.
  | 'spell'
  // ============================================================================================
  // THE SPELLS AREA (docs/plans/spell-upgrades-and-loadout.md §2) — three tabs behind one nav row
  // ============================================================================================
  //
  // The gear area's shape, for the reason the gear area has that shape: these are three faces of
  // ONE question a player brings to a spell bar. `spells` is the corpus ("what is out there, and
  // what does it actually do"), `spellUpgrades` is the mote decision ("what do I spend on"), and
  // `spellLines` (Spell sets) is the answer ("what should I have up"). Three nav rows would have put
  // three parts of one question in a vertical list where nothing said they belonged together, which
  // is precisely the mistake JOS-324 corrected for Gear.
  //
  // `spellLoadout` (the Loadout tab) was retired on 2026-11-30 (owner: "loadout and spell set should
  // be combined into 1"): its sets are the Spell sets tab's suggested set now. A stored
  // `spellLoadout` lands on `spellLines` (`loadStoredView`, `loadSpellTab`).
  //
  // THE FOURTH FACE IS `spell` ABOVE, AND IT IS DELIBERATELY NOT A TAB. A drilldown is reached by
  // clicking a spell name and left by Back; a tab that opened it would have to invent a spell to
  // open it on.
  | 'spells'
  | 'spellUpgrades'
  // Spells > Spell sets (fork #13; once "Lines"): the suggested set, the reference under it, and
  // the sets the game has saved. Since 2026-11-30 also everything the Loadout tab had.
  | 'spellLines'

export const VIEW_KEY = 'eq.view'
export const DEFAULT_VIEW: View = 'overview'

/**
 * What a view is CALLED, once. Two surfaces now say a tab's name out loud — the nav drawer's
 * rows, and a deep-linked drill's Back ("Back to Raid Targets", navOrigin.ts) — and a second copy
 * is exactly how one of them ends up saying "Bosses" while the other says "Raid Targets".
 *
 * A `Record<View, string>` rather than a lookup with a fallback: adding a view to the union
 * without naming it is a type error here, which is the only moment anyone would remember to.
 */
export const VIEW_LABELS: Record<View, string> = {
  overview: 'Overview',
  combat: 'Combat',
  mobs: 'Mobs',
  maps: 'Maps',
  bosses: 'Raid Targets',
  slayer: 'Achievements',
  unlocks: 'Unlocks',
  posky: 'Plane of Sky',
  epics: 'Epic 1.0',
  quests: 'Quests',
  alerts: 'Alerts',
  leveling: 'Leveling',
  skills: 'Skills',
  aa: 'Alt. Adv.',
  tradeskills: 'Tradeskills',
  collections: 'Collections',
  pets: 'Pets',
  macros: 'Macros',
  overlays: 'Overlays',
  loot: 'Loot',
  bazaar: 'Bazaar',
  chat: 'Chat',
  // "Wiki Gaps" (owner, 2026-10-19): what the tab lists is what the WIKI lacks. Label only; the view id stays `gaps`.
  gaps: 'Wiki Gaps',
  // THE TAB IS CALLED EXALTATIONS (owner, 2026-08-06, JOS-42). "Planner" described what the
  // surface does for us; "Exaltations" names the game system the player came here about. The
  // `planner` view id, its route, its `eq.planner.*` keys and every `planner-*` testid are
  // unchanged — this is a label, not a refactor — and since JOS-43 this table is the ONE place a
  // tab is named, so the nav row and a drill's Back button rename together by construction.
  planner: 'Exaltations',
  gear: 'Gear',
  // THE TAB IS CALLED RECOMMENDED (owner, 2026-08-22). "Plan" named the doc's feature; "Recommended"
  // says what the surface hands you — the items and zones it recommends for your level. The `plan`
  // view id, its `eq.plan.*` keys and every `plan-*` testid are unchanged: a
  // label, not a refactor, exactly as the Exaltations rename above.
  plan: 'Recommended',
  // JOS-324. Two words, as a player writes it — the tab bar says it and, the day a wish-list row
  // deep-links into Loot, so will that drill's Back button.
  wishlist: 'Wish list',
  voidMotes: 'Void motes',
  bis: 'Best in slot',
  buffs: 'Buffs',
  timers: 'Timers',
  factions: 'Factions',
  preferences: 'Preferences',
  character: 'Character',
  // Named even though no nav row draws it: this table is also what a drill's Back button reads
  // (navOrigin.ts), so the day a spell page links onward to something else, that something's Back
  // says "Back to Spell" without anybody remembering to come here.
  spell: 'Spell',
  // THE SPELLS AREA. `spells` carries the nav row's name, so the row reads "Spells" while the tab
  // bar under it reads "Spellbook" for the same view - the gear area's own arrangement, where the
  // row says Gear and its first tab says Gear too. The word a player uses for the corpus is
  // "spellbook", and the word for the whole area is "spells"; naming them separately is what lets
  // both be right.
  spells: 'Spellbook',
  spellUpgrades: 'Upgrades',
  spellLines: 'Spell sets'
}

/** The Spells nav row's own name, which is the AREA's name and not its first tab's. */
export const SPELL_AREA_LABEL = 'Spells'

/**
 * Tabs still in BETA: their nav row reads "Quests (beta)" (owner, 2026-12-02: "mark quests and the
 * new collections tabs with the (beta) next to them on the side panel"; Pets the same, 2026-12-04). Marking or unmarking a tab
 * is one word here. Kept out of `VIEW_LABELS` on purpose: a drill's Back button says "Back to
 * Quests", and the Overlays menu, Preferences and What's new keep the plain name too.
 */
export const BETA_VIEWS: readonly View[] = ['quests', 'collections', 'pets', 'chat']

/** Is this tab marked beta in the nav? */
export function isBetaView(view: View): boolean {
  return BETA_VIEWS.includes(view)
}

// Every member of `View` this BUILD can actually render. A view missing here is silently
// bounced to the default on the next launch, so the two lists are edited together — always.
const KNOWN_VIEWS: View[] = [
  'overview',
  'combat',
  'mobs',
  'maps',
  'bosses',
  'slayer',
  'unlocks',
  'posky',
  'epics',
  'quests',
  'alerts',
  'leveling',
  'skills',
  'aa',
  'tradeskills',
  'collections',
  'pets',
  'macros',
  'overlays',
  'loot',
  'bazaar',
  'chat',
  'gaps',
  'planner',
  'gear',
  'plan',
  'wishlist',
  'voidMotes',
  'bis',
  'buffs',
  'timers',
  'factions',
  'preferences',
  'character',
  // THE SPELLS AREA. `SPELL_AREA_VIEWS` below derives its roster from THIS list.
  'spells',
  'spellUpgrades',
  'spellLines'
]

/**
 * A stored view id this build no longer draws, and where it lands instead. The Loadout tab folded
 * into Spell sets on 2026-11-30; the Inventory feature into Loot (Task #55).
 */
const RETIRED_VIEWS: Readonly<Partial<Record<string, View>>> = { inventory: 'loot', spellLoadout: 'spellLines' }

/** The remembered tab, or null when none is remembered or this build no longer draws it. Where the
 *  app then goes is `landingView` (appLanding.ts): the front door, which a hidden Overview moves. */
export function loadStoredView(): View | null {
  const v = localStorage.getItem(VIEW_KEY)
  // A retired view lands on the one that took its place instead of bouncing to the default view.
  const moved = v === null ? undefined : RETIRED_VIEWS[v]
  if (moved !== undefined) return moved
  return v && (KNOWN_VIEWS as string[]).includes(v) ? (v as View) : null
}

// ============================================================================
// THE GEAR AREA — one nav row, four tabs (JOS-324); five since the progression planner
// ============================================================================
//
// THE LAW THIS REPLACES. Until JOS-324 the nav drawer's law was one row per view, full stop, and
// three of those rows were three faces of the SAME question — Gear (what should I be wearing),
// Exaltations (what am I farming for) and the dev-only Character sheet (what am I wearing right
// now). Three rows put three answers to one question in a vertical list where nothing said they
// belonged together, and the third of them hung off the bottom behind a flag. The owner's ruling
// (2026-08-13, the One Coin Four Faces design) collapses them into ONE nav row with an in-area tab
// bar — and adds the fourth face the list had no room to grow: a Wish list (what do I want).
//
// WHAT DID **NOT** CHANGE, and that is the whole point of this shape. The view ids are untouched
// (`gear`, `planner`, `character`, plus the new `wishlist`), App still renders exactly ONE view at
// a time, and every tab switch travels the ordinary `selectView` path a nav row travels. So deep
// links still land, `viewKey` still unmounts the outgoing view on a switch, and the Back stack
// (appRouting.ts / navOrigin.ts / backTargets.ts) keeps its semantics to the letter — a tab click
// is MANUAL navigation and clears the parked trail, which is what a nav-row click always did.
//
// THE ORDER IS THE TAB BAR'S ORDER, and Character is LAST on purpose: it is the only member that
// is not a shopping question.

/** Where the area remembers which tab you were last on. Renderer-only, like `VIEW_KEY`. */
export const GEAR_TAB_KEY = 'eq.gear.tab'

/** The tab the nav row opens when nothing has been remembered — the area's front door. */
export const DEFAULT_GEAR_TAB: View = 'gear'

/**
 * The faces, in tab order — FILTERED BY WHAT THIS BUILD CAN RENDER.
 *
 * Deriving the roster from `KNOWN_VIEWS` rather than re-spelling a per-view gate is what keeps the
 * two lists from disagreeing: a tab appears exactly when the build can draw the view behind it.
 * JOS-327 is the proof it works — graduating the Character tab was one word moved in `KNOWN_VIEWS`
 * above, no edit down here, and no window in which the bar offered a tab that mounts nothing.
 *
 * FOUR UNTIL THE PROGRESSION PLANNER, WHICH MAKES IT FIVE and takes the second seat. `plan` sits
 * immediately RIGHT OF `gear` because it is the same corpus asked a different question — Gear is
 * "what is out there", Plan is "and in what order should I go and get it" — and because the two
 * share every input the area holds (the class pin, the era toggle, the item index). Anywhere
 * further right would have put the socket board and the character sheet between a question and its
 * answer. The ordering rule the run already had is untouched: the shopping questions lead, and
 * intent (Wish list) is still last with truth (Character) beside it.
 */
export const GEAR_AREA_VIEWS: readonly View[] = (
  // Character sits LEFT of Wish list, in the run with everything else (owner ruling 2026-08-13:
  // the right-pushed placement hid the tab well enough that the owner reported it missing).
  // Void motes sits right of Exaltations (owner, 2026-11-19): both are boards about raising what
  // you already wear, and Character stays the sheet itself.
  // Best in slot sits between Gear and Recommended (plans/2026-11-24-bis-sheet.md): the catalog, the
  // best of it on your own tiers, then the route.
  ['gear', 'bis', 'plan', 'planner', 'voidMotes', 'character', 'wishlist'] as const
).filter((v) => (KNOWN_VIEWS as readonly View[]).includes(v))

/** Is this view drawn inside the gear area? (⇒ the nav row reads selected, the tab bar is up.) */
export function isGearAreaView(view: View): boolean {
  return GEAR_AREA_VIEWS.includes(view)
}

/**
 * Which tab the Gear nav row opens.
 *
 * A row that always opened the Gear tab would make the other three cost two clicks forever, and a
 * row that opened whatever you last had would be wrong the first time. So: last-used, defaulting
 * to Gear — validated against `GEAR_AREA_VIEWS`, so a value written by a build that HAD the
 * Character tab cannot strand a packaged user on a tab their build does not draw.
 */
export function loadGearTab(): View {
  const v = localStorage.getItem(GEAR_TAB_KEY)
  return v && (GEAR_AREA_VIEWS as readonly string[]).includes(v) ? (v as View) : DEFAULT_GEAR_TAB
}

/**
 * Remember the area tab, if this view is one. Called on EVERY view change rather than from the
 * tab bar's click handler, because "last-used tab" has to mean the tab you were last standing on
 * however you got there — a deep link and a Back both count.
 */
export function rememberGearTab(view: View): void {
  if (isGearAreaView(view)) localStorage.setItem(GEAR_TAB_KEY, view)
}

// ============================================================================
// THE SPELLS AREA — one nav row, three tabs
// (docs/plans/spell-upgrades-and-loadout.md §2)
// ============================================================================
//
// THE SECOND AREA, AND IT IS THE GEAR AREA'S CONTRACT WITHOUT A LINE OF NEW MACHINERY. Everything
// below is the shape JOS-324 settled on, keyed differently: the view ids are ordinary members of
// the union, App still renders exactly ONE view at a time, and every tab switch travels the same
// `selectView` a nav row travels. So deep links land, `viewKey` unmounts the outgoing view on a
// switch, and the Back stack keeps its semantics to the letter - a tab click is MANUAL navigation
// and clears the parked trail. A bespoke in-area router would have had to re-earn all three.
//
// THE ORDER IS THE TAB BAR'S ORDER, and it is the order the questions arrive in. Spellbook is what
// exists; Upgrades is what to spend on; Spell sets is what to have up. Spell sets is LAST because it
// is the only one of the three that is an answer rather than a question, which is the same reason
// the gear area puts Character and Wish list at its end. (The Loadout tab held that place until
// 2026-11-30, when it folded into Spell sets.)

/** Where the area remembers which tab you were last on. Renderer-only, like `GEAR_TAB_KEY`. */
export const SPELL_TAB_KEY = 'eq.spells.tab'

/** The tab the nav row opens when nothing has been remembered - the area's front door. */
export const DEFAULT_SPELL_TAB: View = 'spells'

/**
 * The faces, in tab order - FILTERED BY WHAT THIS BUILD CAN RENDER.
 *
 * Derived from `KNOWN_VIEWS`, which is what keeps the two lists from disagreeing: a tab appears
 * exactly when the build can draw the view behind it.
 */
export const SPELL_AREA_VIEWS: readonly View[] = (
  ['spells', 'spellUpgrades', 'spellLines'] as const
).filter((v) => (KNOWN_VIEWS as readonly View[]).includes(v))

/** Is this view drawn inside the Spells area? (=> the nav row reads selected, the tab bar is up.) */
export function isSpellAreaView(view: View): boolean {
  return SPELL_AREA_VIEWS.includes(view)
}

/**
 * Which tab the Spells nav row opens: last-used, defaulting to Spellbook.
 *
 * Validated against `SPELL_AREA_VIEWS`, so a stale or hand-edited value cannot strand the user on
 * a tab the build does not draw.
 */
export function loadSpellTab(): View {
  const stored = localStorage.getItem(SPELL_TAB_KEY)
  // The retired Loadout tab opens Spell sets, which took its place.
  const v = stored === null ? null : (RETIRED_VIEWS[stored] ?? stored)
  return v && (SPELL_AREA_VIEWS as readonly string[]).includes(v) ? (v as View) : DEFAULT_SPELL_TAB
}

/**
 * Remember the area tab, if this view is one. Called on EVERY view change rather than from the tab
 * bar's click handler, for `rememberGearTab`'s reason: "last-used tab" has to mean the tab you were
 * last standing on however you got there, and a deep link and a Back both count.
 */
export function rememberSpellTab(view: View): void {
  if (isSpellAreaView(view)) localStorage.setItem(SPELL_TAB_KEY, view)
}
