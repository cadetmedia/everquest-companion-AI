import { type JSX, Suspense, memo, useCallback, useEffect, useState } from 'react'
import { Box, CircularProgress, CssBaseline } from '@mui/material'
import type { AppFocus, CharacterRef } from '@shared/types'
import TitleBar from './components/TitleBar'
import NavDrawer from './components/NavDrawer'
// THE CONTENT COLUMN — everything right of the nav drawer. Moved out of this file at its 400-
// code-line ceiling (JOS-503), where the house rule is to split rather than to ratchet; it carries
// the app's ONE scroller plus the two fixed bands above it (the gear area's in-area tab bar,
// JOS-324, and the engine's launch banner, JOS-503). Its header holds all three arguments.
import MainColumn from './components/MainColumn'
// THE CELEBRATION SURFACE (JOS-510 item 2). The three always-mounted detectors — boss kills, Sky
// turn-ins, level dings — plus the two snackbars they open and the alert player, in ONE component
// that owns its own state and renders nothing else. They used to run at THIS component's root,
// which meant every push to kills / loot / turnins / leveling / character re-rendered the entire
// application tree to feed two snackbars. See its header.
import AppCelebrations from './components/AppCelebrations'
// "Another character's log is active — switch?" (JOS-432). Self-contained: it subscribes to its own
// push and switches through the same `character:set` IPC the title bar uses, so the shell gains an
// element and no state. Main guarantees it can ask at most once per candidate log per app session.
import LogSwitchNudge from './components/LogSwitchNudge'
import SettingsRecoveryNotice from './components/SettingsRecoveryNotice'
import NoLogsEmptyState from './components/NoLogsEmptyState'
import { VIEW_KEY, rememberGearTab, rememberSpellTab, type View } from './appViews'
import { startView } from './appLanding'
// The app's navigation MODEL — the deep-link routers and their nonce contract. See appRouting.ts.
import { useAppRouting, usePrefsRouting, type AppRouting, type PrefsRouting } from './appRouting'
// The mouse's Back button (JOS-201): the app-level answer, behind whatever drill is on screen.
import { useBackFallback, useForwardFallback } from './appBack'
// EVERY TAB IS LOADED ON FIRST USE (efficiency review 2026-12-03): the views below are `lazy(…)`, not
// imports, so the main window's boot chunk carries the shell and the remembered tab only. One
// Suspense boundary for all of them, around the content column (see App). The self-gating tabs go
// through `lazyTab`, which keeps their view check ahead of the fetch.
import { lazyTab, lazyView, preloadLazyViewsOnceEngineUp } from './lazyTab'
import { loadMobCatalog } from './features/mobs/mobCatalog'
// The Sky tab names each item's droppers from the mob catalog, which is off the boot path
// (features/mobs/mobCatalog.ts): the tab opens once both are in, so it never draws without them.
const EpicsView = lazyTab<{ view: View; routing: AppRouting }>('epics', async () => (await import('./features/epics/EpicsView')).default)
const PoskyView = lazyView(async () => (await Promise.all([import('./features/posky/PoskyView'), loadMobCatalog()]))[0])
const LootView = lazyView(() => import('./features/loot/LootTabs'))
const LevelingTabs = lazyView(() => import('./features/leveling/LevelingTabs'))
const SkillsTab = lazyTab('skills', async () => (await import('./features/skills/SkillsView')).SkillsTab)
const AaTab = lazyTab('aa', async () => (await import('./features/aa/AaView')).AaTab)
const TradeskillsTab = lazyTab('tradeskills', async () => (await import('./features/tradeskills/TradeskillsView')).TradeskillsTab)
const CollectionsTab = lazyTab('collections', async () => (await import('./features/collections/CollectionsTab')).CollectionsTab)
// PETS (fork #18, 2026-12-04): the Pet Den, loaded on first use.
const PetsTab = lazyTab('pets', async () => (await import('./features/pets/PetsTab')).PetsTab)
const ChatTab = lazyTab('chat', async () => (await import('./features/chat/ChatTab')).ChatTab)
const MacrosTab = lazyTab('macros', async () => (await import('./features/macros/MacrosView')).MacrosTab)
const PlannerView = lazyView(() => import('./features/planner/PlannerView'))
const GearView = lazyView(() => import('./features/gear/GearView'))
const VoidMoteView = lazyView(() => import('./features/gear/VoidMoteView'))
const BisTab = lazyTab('bis', async () => (await import('./features/gear/BisView')).BisTab)
// The gear area's third tab (JOS-324).
const WishlistView = lazyView(() => import('./features/wishlist/WishlistView'))
const PlanView = lazyView(() => import('./features/plan/PlanView'))
const BossView = lazyView(() => import('./features/bosses/BossView'))
const MobsView = lazyView(() => import('./features/mobs/MobsView'))
const MapsView = lazyView(() => import('./features/maps/MapsView'))
const CombatView = lazyView(() => import('./features/combat/CombatView'))
const OverviewView = lazyView(() => import('./features/overview/OverviewView'))
const AlertsView = lazyView(() => import('./features/alerts/AlertsView'))
const BuffsView = lazyView(() => import('./features/buffs/BuffsView'))
const TimersView = lazyView(() => import('./features/timers/TimersView'))
const PreferencesView = lazyView(() => import('./features/preferences/PreferencesView'))
const OverlaysView = lazyView(() => import('./features/overlays/OverlaysView'))
// TWO FACTS THE PREFERENCES SNAPSHOT CANNOT LEARN FROM A CARD: what the X does (JOS-139 — the tray
// menu carries the same checkbox) and WHICH OVERLAYS ARE OPEN (JOS-408 — the title bar's Overlay
// menu opens them, and the Appearance rows tag a closed one). Both are recorded HERE, at the root.
// See the effect.
import { peekPrefsSnapshot, recordPref } from './features/preferences/prefsSnapshot'
// The CHARACTER SHEET (JOS-45, released JOS-327). It used to come through `unreleasedCharacter.tsx`
// — a `UNRELEASED ? lazy(() => import(…)) : null` wrapper whose whole job was to
// keep the tree out of packaged bytes. The owner released the tab, so that file is gone and this is
// an ordinary lazy view like the ones above it.
const CharacterView = lazyView(() => import('./features/character/CharacterView'))
// The FACTIONS TAB, lazily loaded; its view check lives in its own file (the SpellDrill
// arrangement), so this switch pays no branch for it. See unreleasedFactions.tsx.
import UnreleasedFactionsView from './unreleasedFactions'
// The BAZAAR tab; its view check lives in its own file.
import UnreleasedBazaarView from './unreleasedBazaar'
// The GAPS tab; its view check lives in its own file.
import UnreleasedGapsView from './unreleasedGaps'
const SpellDrill = lazyTab('spell', async () => (await import('./features/spells/SpellPage')).SpellDrill)
// THE SPELLS AREA (docs/plans/spell-upgrades-and-loadout.md). One import and one branch for three
// views - `unreleasedSpells.tsx` holds the `lazy(…)` trio and the view test, so this file gains a
// line rather than nine.
import UnreleasedSpellsView from './unreleasedSpells'
// THE QUESTS TAB (plans/2026-12-01-quests.md): lazy, its view check in the feature file.
import { QuestsTab } from './features/quests/QuestsTab'
import { AppLinkProvider } from './lib/appLinks'
// Every "on the way to" chip is a link the same way (lib/unlockLink.tsx).
import { UnlockLinkProvider, useOpenUnlock } from './lib/unlockLink'
// The ACHIEVEMENTS and UNLOCKS tabs; each view check lives in its own file.
import UnreleasedSlayerView from './unreleasedSlayer'
import UnreleasedUnlocksView from './unreleasedUnlocks'
// What's new (JOS-73). The teaser strip is one quiet line along the bottom edge, never a modal,
// and renders nothing unless this launch is the first one after an update. See
// features/whatsnew/WhatsNewTeaser.tsx.
import { WhatsNewTeaser } from './features/whatsnew/WhatsNewTeaser'
import { useLiveDot } from './lib/useLiveDot'
import { relistOnFocus, showsNoLogs } from './lib/noLogs'
import { MetInLogFeed } from './lib/useMetInLog'
import { FindBar } from './components/FindBar'

/**
 * The views the router reaches with at most ONE callback — split out of `ViewContent` purely as
 * factoring: the switch is one branch per view, so every view added to the app costs the
 * enclosing function a point of cyclomatic complexity, and the deep-linked views (the ones
 * carrying a nonce'd payload) are the half worth reading. Behaviour is identical: the `key`
 * still lives on each view, so a character rebuild still remounts them.
 *
 * Loot rides here rather than beside Mobs and Combat because its payload is a plain string with
 * no defaults to compose — but it IS a deep link, and it obeys the same nonce contract they do.
 */
function PlainView({
  view,
  viewKey,
  routing,
  onOpenVoicePrefs,
  onOpenOverlayPrefs
}: {
  view: View
  viewKey: string
  routing: AppRouting
  /** CONTRACT with the alerts wave: AlertsView's optional "take me to the voice settings" hook.
   *  Spread rather than named so this tree compiles whether or not that prop exists yet. */
  onOpenVoicePrefs: () => void
  /** The same contract for Preferences → Overlays (JOS-378): the alert editor's on-screen block
   *  links there when the banner overlay is off. */
  onOpenOverlayPrefs: () => void
}): JSX.Element {
  return (
    <>
      {/* The Loot tab stays MOUNTED across a deep link (no `key` churn on item change) —
          remounting per character rebuild only, exactly like Mobs and Combat. Its own doors out:
          the drill-down's source mobs and zones link exactly as the Gear row that may have sent
          the reader here does (dropLinks.ts). */}
      {view === 'loot' && (
        <LootView
          key={viewKey}
          focusItem={routing.lootItem}
          focusNonce={routing.lootNonce}
          onFocusConsumed={routing.clearLootFocus}
          nav={routing.nav} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} onOpenQuest={routing.openQuest}
        />
      )}
      {/* Maps remounts per character rebuild like the rest: the zone it auto-opens comes from
          the character module, which re-hydrates under the new character anyway. Its two routes
          out: a pane row's page button opens the mob, a wished drop's name opens the item. */}
      {view === 'maps' && (
        <MapsView
          key={viewKey}
          nav={routing.nav}
          onOpenMob={routing.openMob}
          onOpenLoot={routing.openLoot}
          onOpenLeveling={() => {
            routing.openLeveling()
          }}
          onOpenStep={routing.openQuestStep}
        />
      )}
      {/* Leveling stays MOUNTED across a deep link like Loot and Mobs: the level a toast asked
          for arrives through the nonce, not through a remount. */}
      {view === 'leveling' && (
        <LevelingTabs
          key={viewKey}
          focusLevel={routing.levelFocus}
          focusNonce={routing.levelNonce}
          onFocusConsumed={routing.clearLevelFocus}
          // JOS-78: the in-window drops panel links OUT to an item's Loot drill-down, through the
          // same opener the Planner's donor names use — so the drill's Back returns HERE.
          onOpenLoot={routing.openLoot}
          onOpenWhereToLevel={routing.openWhereToLevel}
        />
      )}
      {/* The Planner's SETS need no props: they are character-scoped in the store, so the
          remount `key` is the whole character contract. The one prop it takes is the app's own
          router — every donor name in the pane links OUT to that item's Loot drill-down. */}
      {view === 'planner' && <PlannerView key={viewKey} onOpenLoot={routing.openLoot} />}
      {/* GEAR (JOS-284) keys on the character contract for the same reason: the table reads the
          committed corpus, which is character-independent, so the remount `key` is the whole
          character contract and every item name links OUT to that item's Loot drill-down — which
          is where the per-item tier block is drawn. The drop trio's doors (fork decision, kaltinril 2026-08-17):
          the Mob cell opens the mob's page, the Zone cell opens that zone's map — GearTable
          states both contracts. One line on purpose: this file sits at its
          400-code-line ceiling and every mount pays from it. */}
      {view === 'gear' && <GearView key={viewKey} onOpenLoot={routing.openLoot} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} />}
      {/* WISH LIST (JOS-324's tab, JOS-326's feature) — one flat list of items this character has
          decided they want, grouped by where to go and get them. Keyed like the rest because a
          wish list is a CHARACTER's: the rebuild counter is how this app says that, and the
          remount is what re-reads the store under the new one. The props are the app's router —
          every wish name links OUT to that item's Loot drill-down (the contract the Exaltations
          tab's donor names use, so the drill's Back arrow comes home here), and the route's zone
          headings and camp mobs open the Maps tab and the mob's page, the drop trio's doors. */}
      {view === 'wishlist' && <WishlistView key={viewKey} onOpenLoot={routing.openLoot} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} />}
      {/* VOID MOTES (owner, 2026-11-19): a gear-area tab. Keyed like the rest: what is worn is one character's. */}
      {view === 'voidMotes' && <VoidMoteView key={viewKey} onOpenLoot={routing.openLoot} />}
      <BisTab view={view} viewKey={viewKey} onOpenLoot={routing.openLoot} />

      {view === 'buffs' && <BuffsView key={viewKey} onGo={routing.selectView} />}
      {/* SKILLS (fork #6). Its view check lives in its own file for the SpellDrill's reason. */}
      <SkillsTab view={view} viewKey={viewKey} />
      <AaTab view={view} viewKey={viewKey} onGo={routing.selectView} onOpenTradeskill={routing.openTradeskills} />
      {/* TRADESKILLS (fork #6). Its view check lives in its own file, as the Skills tab's does. */}
      <TradeskillsTab view={view} viewKey={viewKey} routing={routing} />
      <CollectionsTab view={view} viewKey={viewKey} onOpenLoot={routing.openLoot} />
      <PetsTab view={view} viewKey={viewKey} routing={routing} />
      <ChatTab view={view} viewKey={viewKey} />
      {/* MACROS (fork #11). Its view check lives in its own file; not keyed by character. */}
      <MacrosTab view={view} />
      {/* The Plan tab (its place in the gear area's tab bar comes from appViews, not this list).
          Its routes out (user rulings, 2026-08-18): item names to the Loot drill-down, zone chips
          and run headings to the Maps tab, and a named witness mob's name to the mob's own page.
          One line on purpose: this file sits at its 400-code-line ceiling and every mount pays from it. */}
      {view === 'plan' && <PlanView key={viewKey} onOpenLoot={routing.openLoot} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} />}
      {/* Respawn clocks (JOS-194). Character-scoped like the rest: the remount `key` is the
          whole contract, since the watch list lives in the store and the clocks are re-derived
          by the fold the character switch kicks off. */}
      {view === 'timers' && <TimersView key={viewKey} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} />}
      {view === 'alerts' && <AlertsView key={viewKey} {...{ onOpenVoicePrefs, onOpenOverlayPrefs }} />}
      {/* CHARACTER (JOS-45, released JOS-327). It sits HERE, below the no-characters gate:
          this tab reads the game log (name, level, loadout)
          and the character's own inventory dump, so a machine with no EverQuest install has nothing
          to show it. Keyed like the rest — the sheet and its carry-all ledger are one character's,
          and the remount is how this app says that. */}
      {view === 'character' && <CharacterView key={viewKey} />}
      <UnreleasedSlayerView view={view} viewKey={viewKey} routing={routing} />
      <UnreleasedUnlocksView view={view} viewKey={viewKey} routing={routing} />
      <UnreleasedBazaarView view={view} viewKey={viewKey} onOpenLoot={routing.openLoot} />
      <UnreleasedGapsView view={view} viewKey={viewKey} onOpenMapZone={routing.openMapZone} />
      {/* THE SPELL DRILLDOWN (JOS-508). Its view check and its payload check live in the feature
          file, not here: this switch is one branch per view and a branch needing both would have
          cost `PlainView` two points of the measured complexity ceiling. */}
      <SpellDrill view={view} viewKey={viewKey} routing={routing} />
      {/* FACTIONS. Its view check lives in unreleasedFactions.tsx for the SpellDrill's reason. */}
      <UnreleasedFactionsView view={view} viewKey={viewKey} routing={routing} />
      {/* THE SPELLS AREA. Its own view test lives in the feature file for `SpellDrill`'s reason -
          three branches here would cost `PlainView` three points of the measured complexity
          ceiling, and this file is at its line ceiling already. */}
      <UnreleasedSpellsView view={view} viewKey={viewKey} />
      <EpicsView view={view} key={viewKey} routing={routing} />
      <QuestsTab view={view} viewKey={viewKey} routing={routing} />
    </>
  )
}

/** Which feature view is on screen. Preferences renders even with zero characters — it's how
 *  a user fixes the install path, so the fresh-machine empty state must never hide it. */
function ViewContent({
  view,
  hasCharacters,
  viewKey,
  routing,
  onOpenPreferences,
  onOpenLeveling,
  prefs
}: {
  view: View
  hasCharacters: boolean
  viewKey: string
  routing: AppRouting
  onOpenPreferences: () => void
  /** Overview's leveling card → the Leveling tab, carrying no level (`openLoot`'s idiom: ONE
   *  opener, with or without a payload). It went through `AppRouting` the day the tab gained a
   *  deep link of its own — two openers for one destination is how they drift apart. */
  onOpenLeveling: () => void
  /** Which Preferences section a deep link asked for, and the way to retire that request. */
  prefs: PrefsRouting
}): JSX.Element {
  // ABOVE THE EARLY RETURNS, because hooks are. Both were inline arrows until JOS-510 item 2 —
  // harmless while this component re-rendered with the whole app anyway, and now the difference
  // between `PlainView` seeing stable props and seeing two fresh functions every time.
  const { openSection } = prefs
  const onOpenVoicePrefs = useCallback(() => openSection('voice'), [openSection])
  const onOpenOverlayPrefs = useCallback(() => openSection('overlays'), [openSection])
  if (view === 'preferences') {
    return <PreferencesView key={prefs.section ?? 'prefs'} section={prefs.section} />
  }
  // OVERLAYS (owner, 2026-11-28) also renders with zero characters: like Preferences it is settings.
  if (view === 'overlays') return <OverlaysView onOpenPrefs={openSection} />
  if (!hasCharacters) return <NoLogsEmptyState onOpenPreferences={onOpenPreferences} />
  // EVERY SPELL NAME BELOW THIS LINE IS A LINK (JOS-508) — one provider rather than a prop threaded
  // through AlertsView, BuffsView and LevelingView to the five places a name is drawn.
  // `lib/spellLink.tsx`'s header carries the argument; the short form is that whether a spell name
  // links is a property of the APP, not a per-caller decision. It sits HERE rather than at App's
  // root because this is the exact subtree that draws spell names: Preferences
  // returns above it and draws none, and the overlay bundle — a different window, mounting
  // no provider at all — keeps the plain text it has always had. `AppLinkProvider` (lib/appLinks.tsx)
  // is that spell provider plus the Tradeskills door (lib/tradeskillLink.tsx), mounted as one element.
  return (
    <AppLinkProvider routing={routing} openPrefs={openSection}>
      <PlainView
        view={view}
        viewKey={viewKey}
        routing={routing}
        onOpenVoicePrefs={onOpenVoicePrefs}
        onOpenOverlayPrefs={onOpenOverlayPrefs}
      />
      {/* The Mobs tab stays MOUNTED across a deep link (no `key` churn on target
          change) — remounting per character rebuild only, like every other view. */}
      {view === 'mobs' && (
        <MobsView
          key={viewKey}
          target={routing.mobTarget}
          targetNonce={routing.mobNonce}
          onTargetConsumed={routing.clearMob}
          // A drop dialog's route onward to the Loot tab (fork decision, kaltinril 2026-08-17) — the same
          // openLoot contract every other item name in the app already deep-links through —
          // and the page's own zone line out to the Maps tab, the drop trio's other door.
          // One line with nav on purpose: App.tsx sits at its 400-code-line ceiling.
          nav={routing.nav} onOpenLoot={routing.openLoot} onOpenMapZone={routing.openMapZone}
        />
      )}
      {view === 'bosses' && <BossView key={viewKey} onOpenMob={routing.openMob} onOpenMapZone={routing.openMapZone} />}
      {/* Sky quest items name the mob that drops them, so the tracker links out to the Mobs
          tab exactly the way the boss roster does — and, since 2026-08-04, out to the LOOT
          drill-down for the item itself (owner: clicking a Sky item you are hovering should
          take you to its item page). It keeps its remount `key`: both deep links run the other
          way (out of posky). Its own INBOUND link — a celebration toast anchored at the quest
          that just completed — rides the nonce props instead, so the remount key stays what it
          always was: one per character rebuild. */}
      {view === 'posky' && (
        <PoskyView
          key={viewKey}
          onOpenMob={routing.openMob}
          onOpenLoot={routing.openLoot}
          focusQuest={routing.questKey}
          focusNonce={routing.questNonce}
          onFocusConsumed={routing.clearQuestFocus}
        />
      )}
      {view === 'overview' && (
        <OverviewView
          key={viewKey}
          world={viewKey}
          onOpenCombat={routing.openCombat}
          onOpenMob={routing.openMob}
          onOpenLoot={routing.openLoot}
          onOpenLeveling={onOpenLeveling}
          onOpenView={routing.selectView}
        />
      )}
      {/* Like Mobs, the Combat tab stays MOUNTED across a deep link — the focus arrives
          through the nonce, not through a remount. */}
      {view === 'combat' && (
        <CombatView
          key={viewKey}
          world={viewKey}
          focus={routing.combatFocus}
          focusNonce={routing.combatNonce}
          onFocusConsumed={routing.clearCombatFocus}
        />
      )}
    </AppLinkProvider>
  )
}

/**
 * THE MEMO BOUNDARY (JOS-510 item 2), and the whole reason item 3 had to land first.
 *
 * Everything right of the nav drawer hangs off this one element, so this is the seam where a
 * re-render of the app SHELL stops being a re-render of every tab, card and meter on screen.
 * Its props are now all stable by construction: `view`, `hasCharacters` and `viewKey` are
 * primitives; `routing` and `prefs` are memoized objects (appRouting.ts); and the three callbacks
 * App hands down are `useCallback`s. So a shell re-render that changed none of them compares equal
 * here and the entire content subtree is skipped.
 *
 * WHAT THAT ACTUALLY BUYS, concretely. App still re-renders for its own reasons — the character
 * list arriving, the live dot — and every one of those used to walk the whole tree.
 *
 * `PlainView` deliberately gets NO memo of its own. It sits inside this boundary and takes the
 * same `routing` and `viewKey` this does, so by the time it renders at all one of its own props
 * has genuinely changed — a second comparison there would cost a comparison and skip nothing.
 */
const ViewContentMemo = memo(ViewContent)

/**
 * THE BOTTOM EDGE, and the one thing allowed to occupy it.
 *
 * A one-line strip: fixed-position and portalled, so it floats over the content area without
 * reflowing anything, and it is never a modal — this app must never interrupt play. It renders
 * null unless it has something to say (the first launch after an update).
 *
 * A component rather than a line in App because App is at its factoring ceiling — and because
 * "what may appear along the bottom" is a real thing to be able to read in one place.
 */
function BottomStrips({ prefs }: { prefs: PrefsRouting }): JSX.Element {
  return <WhatsNewTeaser onOpen={() => prefs.openSection('whatsnew')} />
}

/**
 * Switch the tailed character (the title bar's selector).
 *
 * Module-level, with the state write handed in, because App sits at the 100-code-line function
 * ceiling. `applied` runs ONLY when main actually moved: a refused switch must leave the selector
 * and the live dot exactly as they were rather than optimistically clearing them.
 */
async function selectCharacter(
  logPath: string,
  applied: (character: CharacterRef) => void
): Promise<void> {
  const res = await window.eq.setCharacter(logPath)
  if (res.ok && res.character) applied(res.character)
}

/**
 * The memoized openers a deep link can reach. Passed as ONE object so the router stays inside the
 * parameter ceiling; every member is a `useCallback` from appRouting, which is what lets the
 * `app:focusView` subscription stay a mount-only effect.
 */
interface DeepLinkOpeners {
  openMob: (t: { mob: string }) => void
  openQuest: (quest?: string) => void
  openLeveling: (level?: number) => void
  /** A bare `{view}` focus is a tab switch, so it takes the app's MANUAL navigator (JOS-43). */
  selectView: (v: View) => void
}

/**
 * A DEEP LINK from another window landed (Task #64) — main has already raised + focused us.
 * Three destinations: the Mobs tab, optionally drilled into a specific mob (a click on the events
 * overlay's con rows); the Plane of Sky tab, optionally ANCHORED at the quest that just completed
 * (docs/plans/celebration-toasts.md T6, finished in wave O2); and the Leveling tab, optionally
 * anchored at the level that just dinged (docs/plans/levelup-whats-new.md §2).
 *
 * Every payload field is optional on purpose: a bare view is a tab switch, a view with its anchor
 * is a drill. The nonce lives in the opener, so the same anchor twice arrives twice.
 *
 * A module-level function rather than an inline closure because App is at its factoring ceiling
 * and this is the branchy part of that effect, not the subscription bookkeeping around it.
 */
function applyDeepLink(focus: AppFocus | null, open: DeepLinkOpeners): void {
  if (focus?.view === 'posky') {
    open.openQuest(focus.quest)
    return
  }
  if (focus?.view === 'leveling') {
    open.openLeveling(focus.level)
    return
  }
  if (focus?.view !== 'mobs') return
  if (focus.mob) open.openMob({ mob: focus.mob })
  else open.selectView('mobs')
}

/**
 * THE TWO PREFERENCES FACTS THAT CHANGE WHERE THE PREFERENCES PANE CANNOT SEE THEM.
 *
 * The pane's cards seed from a warm snapshot (JOS-340, features/preferences/prefsSnapshot.ts) and
 * that cache is otherwise only ever written by a card's OWN reply — so anything moved from another
 * surface would be invisible in the pane until the next launch. Two things are:
 *
 *   * WHAT THE X DOES (JOS-139). The tray icon's menu carries the same checkbox, and it is used
 *     precisely while this window is hidden.
 *   * WHICH OVERLAYS ARE OPEN (JOS-408). The Appearance section's rows tag a row whose window is
 *     closed — the one control there whose honest answer to "what does pressing this change on
 *     screen" is "nothing yet" — and the thing that opens those windows is the TITLE BAR's Overlay
 *     menu, used with Preferences nowhere in sight. The card subscribes too, for a pane that is
 *     already open; this is what makes the NEXT mount right.
 *
 * Its own function rather than two more `const off…`s inside App's effect: that component is at the
 * repo's 100-code-line-per-function ceiling, and these two subscriptions are one idea.
 */
function keepPrefsSnapshotCurrent(): () => void {
  const offTray = window.eq.onCloseToTray((p) => {
    recordPref('closeToTray', p)
  })
  // The cursor overlay's on/off hotkey flips its switch with Preferences nowhere in sight.
  const offRing = window.eq.onCursorRingChanged((p) => {
    recordPref('cursorRing', p)
  })
  const offOverlays = window.eq.onOverlayState((s) => {
    const cur = peekPrefsSnapshot()?.overlayOpen
    if (cur) recordPref('overlayOpen', { ...cur, [s.kind]: s.open })
  })
  // Per-overlay sizes and alphas change from the windows and the Overlay menu's reset too.
  const offScales = window.eq.onOverlayTextScales((m) => {
    recordPref('overlayTextScales', m)
  })
  const offAlphas = window.eq.onOverlayBgAlphas((m) => {
    recordPref('overlayBgAlphas', m)
  })
  return () => {
    offTray()
    offRing()
    offOverlays()
    offScales()
    offAlphas()
  }
}

export default function App(): JSX.Element {
  // The remembered tab, or the front door when it is gone or hidden (appLanding.ts).
  const [view, setView] = useState<View>(startView)
  const [character, setCharacter] = useState<CharacterRef | null>(null)
  const [characters, setCharacters] = useState<CharacterRef[]>([])
  // The live dot: lit by a module's cursor, never by the world-changed frame, and off whenever the
  // log-read status is not ok (lib/useLiveDot.ts). It clears itself on a rebuild.
  const { live, clear: clearLive } = useLiveDot()
  const [rebuild, setRebuild] = useState(0)

  // `view` goes IN as well as out: the router parks the tab a cross-view deep link is leaving, so
  // the drill it opens can offer a Back that returns there (JOS-43, navOrigin.ts).
  const routing = useAppRouting(view, setView)
  const prefsRouting = usePrefsRouting(view, routing.selectView)
  const { openMob, openQuest, openLeveling, selectView } = routing
  // The mouse's Back button, when no drill on screen claimed it (JOS-201): the SAME parked-origin
  // walk every Back affordance in the app reads. `back()` reports whether it navigated, so a press
  // with nothing parked is a no-op rather than a surprise tab switch.
  useBackFallback(routing.nav.back)
  useForwardFallback(routing.nav.forward)

  // Remember the selected tab across launches (renderer-only) — and, when that tab is one of the
  // gear area's four, remember it a SECOND time as the area's last-used tab (JOS-324). Two keys
  // because they answer two questions: `eq.view` is "where was I", which relaunch restores, while
  // `eq.gear.tab` is "which door does the Gear nav row open", which has to survive visits to every
  // other tab in the app. Written here rather than in the tab bar's click handler so that arriving
  // by deep link or by Back counts as using the tab, which is what a reader means by last-used.
  useEffect(() => {
    localStorage.setItem(VIEW_KEY, view)
    rememberGearTab(view)
    // …and the same for the Spells area. Two areas, two keys, one effect: both answer "which door
    // does this nav row open", and both have to survive visits to every other tab in the app.
    rememberSpellTab(view)
  }, [view])

  // Every tab's chunk at idle once the engine is up, so a first visit never waits on one (lazyTab.tsx).
  useEffect(() => preloadLazyViewsOnceEngineUp(), [])

  useEffect(() => {
    void window.eq.getCharacter().then(setCharacter)
    void window.eq.listCharacters().then(setCharacters)
    // FIX 3: main pushes onCharacter once state is fully rebuilt (startup + switch).
    // Sync the character and bump a rebuild counter so views reliably remount and
    // re-fetch their snapshots against the freshly-rebuilt state.
    const offChar = window.eq.onCharacter((c) => {
      setCharacter(c)
      setRebuild((n) => n + 1)
      // A switch can land on a log created after the list was read (the switch card's new
      // character, 2026-10-19), which would leave the picker showing "Select character".
      void window.eq.listCharacters().then(setCharacters)
    })
    // The EQ install dir changed (Settings override applied/cleared): re-list the
    // characters so the TitleBar selector reflects the new folder. Main separately
    // pushes onCharacter if the active tail moved.
    const offEqConfig = window.eq.onEqConfigChanged(() => {
      void window.eq.listCharacters().then(setCharacters)
    })
    const offFocus = window.eq.onFocusView((focus) =>
      applyDeepLink(focus, { openMob, openQuest, openLeveling, selectView })
    )
    const offPrefs = keepPrefsSnapshotCurrent()
    // A list read while the folder was away, or before the log existed, used to stand until restart.
    const offList = relistOnFocus(window, () => window.eq.listCharacters(), setCharacters)
    return () => {
      offList()
      offChar()
      offEqConfig()
      offFocus()
      offPrefs()
    }
  }, [openMob, openQuest, openLeveling, selectView])

  const onCharacterSwitched = (c: CharacterRef): void => {
    setCharacter(c)
    clearLive()
  }

  const viewKey = `${character?.logPath ?? 'none'}#${rebuild}`
  // The three callbacks that cross the memo boundary below. Inline arrows here would hand
  // `ViewContentMemo` three fresh functions on every shell re-render and it would never bail out
  // once — the boundary would cost a comparison and buy nothing.
  const onOpenPreferences = useCallback(() => selectView('preferences'), [selectView])
  // Every "on the way to" chip opens the Unlocks tab on its unlock (lib/unlockLink.tsx), while
  // the tab exists: the provider below publishes nothing in a build without it.
  const openUnlock = useOpenUnlock(selectView)
  const onOpenLeveling = useCallback(() => openLeveling(), [openLeveling])
  // The no-logs screen never covers an attached character, whatever the list says (lib/noLogs.ts).
  const hasCharacters = !showsNoLogs(characters, character)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <CssBaseline />

      {/* The single frameless title bar: brand + live dot + character selector +
          window min/max/close buttons. Replaces the OS chrome AND the old AppBar. */}
      <TitleBar
        live={live}
        character={character}
        characters={characters}
        onSelectCharacter={(logPath) => void selectCharacter(logPath, onCharacterSwitched)}
        onOpenPicker={() => void window.eq.listCharacters().then(setCharacters)}
        onOpenLootPrefs={() => prefsRouting.openSection('drop-obs')}
        onOpenMacros={() => routing.openViewBack('macros')}
      />

      {/* Everything below the bar: nav drawer + main content, side by side. The engine's launch
          banner (JOS-503) is mounted inside `MainColumn`, above the scroller — see its header. */}
      <Box sx={{ display: 'flex', flexGrow: 1, minHeight: 0 }}>
        {/* MANUAL navigation: `selectView`, not the raw setter — the user choosing a tab by hand
            is also the user ending whatever deep-link journey was parked (navOrigin.ts). */}
        {/* …and it takes the prefs router the way `BottomStrips` does (JOS-254): the patch-notes
            icon beside the version number in the chip at its foot opens a Preferences SECTION,
            which is not a view, so the destination travels as the router rather than as a tab. */}
        <NavDrawer view={view} onSelect={selectView} prefs={prefsRouting} />

        <MainColumn view={view} onSelect={selectView}>
          <UnlockLinkProvider open={openUnlock}>
            {/* The one boundary for every lazy tab: a tab's chunk loads the first time it opens. */}
            <Suspense fallback={<CircularProgress size={20} />}>
              <ViewContentMemo
                view={view}
                hasCharacters={hasCharacters}
                viewKey={viewKey}
                routing={routing}
                prefs={prefsRouting}
                onOpenPreferences={onOpenPreferences}
                onOpenLeveling={onOpenLeveling}
              />
            </Suspense>
          </UnlockLinkProvider>
        </MainColumn>
      </Box>

      {/* The three always-mounted celebration watches, the two snackbars they open, and the alert
          player — all of it below this component rather than inside it, so a push to any of the
          four modules they read re-renders THEM and not the app. See AppCelebrations. */}
      <AppCelebrations />

      {/* What the player's own log met (mobs, items, zones), fed to the era predicates once for the
          window: the log outranks a wiki era banner. Renders nothing; see lib/useMetInLog. */}
      <MetInLogFeed />

      <LogSwitchNudge />
      <SettingsRecoveryNotice />

      {/* The bottom edge: the what's-new teaser (JOS-73), a slim bar rather than a modal, which
          renders nothing most launches. See BottomStrips above. */}
      <BottomStrips prefs={prefsRouting} />

      {/* Ctrl+F: find text on the page (owner, 2026-12-09). The app window only; overlays have their own root. */}
      <FindBar />
    </Box>
  )
}
