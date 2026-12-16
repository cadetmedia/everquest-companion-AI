// quests/questData.ts — the Quests tab's data, loaded once on first use: the quest catalog
// (quests.json, the file the Factions tab reads) and the three quest pack files. Dynamic imports, so
// nothing here is parsed at app start.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { QuestData, QuestEntry } from '@shared/types'
import { addBeastlord } from '../../../../shared/quests/epicRoutes'
import { loadQuestPack } from '../../../../shared/quests/questPackCodec'
import type { QuestDetailIndex, QuestItemIndex, QuestNpcIndex } from '@shared/quests/types'

export interface QuestTabData {
  quests: readonly QuestEntry[]
  byPage: ReadonlyMap<string, QuestEntry>
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
}

export interface QuestDataState extends QuestTabData {
  loading: boolean
  /** set when the bundled files could not be read */
  error?: string
}

const EMPTY: QuestTabData = { quests: [], byPage: new Map(), details: {}, items: {}, npcs: {} }

async function readQuestFiles(): Promise<QuestTabData> {
  const [catalog, details, items, npcs] = await Promise.all([
    import('../../data/eqlegends/quests.json'),
    import('../../data/eqlegends/questDetails.json'),
    import('../../data/eqlegends/questItems.json'),
    import('../../data/eqlegends/questNpcs.json')
  ])
  const quests = (catalog.default as unknown as QuestData).quests
  // The three files are slim in the repo and packed in a build: loadQuestPack takes either form
  // and fills what neither holds (step ids and order, usedBy).
  const pack = loadQuestPack({ details: details.default, items: items.default, npcs: npcs.default, quests })
  const data = addBeastlord({ quests, ...pack })
  return { ...data, byPage: new Map(data.quests.map((q) => [q.page, q])) }
}

const LOADING: QuestDataState = { ...EMPTY, loading: true }
const FAILED: QuestDataState = { ...EMPTY, loading: false, error: 'Could not read the quest data. Restart the app to try again.' }

/** The window's one copy of the quest data, as a store every reader subscribes to. */
export interface QuestDataStore {
  /** the data if it has loaded */
  now: () => QuestTabData | null
  /** load it (once for the session; a failed load is tried again on the next ask) */
  load: () => Promise<QuestTabData>
  subscribe: (onChange: () => void) => () => void
  /** loading, then the same loaded object for the session (or the failure) */
  snapshot: () => QuestDataState
}

/**
 * The load-once store behind `useQuestData` (`read` is a parameter so a test can hand it a fake).
 *
 * A STORE, NOT A COMPONENT'S OWN STATE (owner, 2026-12-08: "it shouldn't take minutes for the overlay to
 * display what's already showing on the quests page"). The hook used to copy the data into each
 * component's `useState` and load it in an effect that returned early when the data had already landed.
 * A reader rendered while the load was out, whose effect ran only after another reader's load had
 * landed (the overlay feed, mounted from a lazy chunk while the Quests tab loaded the data, its commit
 * held by Suspense's reveal throttle), kept `loading: true` for as long as it stayed mounted: the overlay
 * said "Loading your quests…" while the tab drew the plan. Every reader now reads one snapshot through
 * `useSyncExternalStore`, which re-reads it after subscribing, so a load that lands between a render and
 * its subscription is seen.
 */
export function createQuestDataStore(read: () => Promise<QuestTabData>): QuestDataStore {
  let loaded: QuestTabData | null = null
  let pending: Promise<QuestTabData> | null = null
  let state = LOADING
  const subs = new Set<() => void>()
  const publish = (next: QuestDataState): void => {
    if (next === state) return
    state = next
    for (const s of [...subs]) s()
  }
  const load = (): Promise<QuestTabData> => {
    if (loaded) return Promise.resolve(loaded)
    if (pending === null) {
      // a retry after a failure says loading again while it reads
      publish(LOADING)
      pending = read().then(
        (data) => {
          loaded = data
          publish({ ...data, loading: false })
          return data
        },
        (e: unknown) => {
          pending = null
          publish(FAILED)
          throw e
        }
      )
    }
    return pending
  }
  return {
    now: () => loaded,
    load,
    subscribe: (onChange) => {
      subs.add(onChange)
      if (loaded === null) load().catch(() => undefined)
      return () => {
        subs.delete(onChange)
      }
    },
    snapshot: () => state
  }
}

const store = createQuestDataStore(readQuestFiles)

/** The data if it has loaded, for a reader that loads it only when it needs it (the item warning). */
export const questDataNow = (): QuestTabData | null => store.now()

/** Load the data (once for the session; a failed load is tried again on the next ask). */
export const loadQuestData = (): Promise<QuestTabData> => store.load()

/** The tab's data; `loading` until the first load lands, then the same object for the session. */
export function useQuestData(): QuestDataState {
  return useSyncExternalStore(store.subscribe, store.snapshot)
}

/** What a reader of the page ids takes: the quest details, and whether they have loaded (the seam's shape). */
export interface QuestIdData {
  loading: boolean
  details: QuestDetailIndex
}

const NOT_LOADED: QuestIdData = { loading: true, details: {} }

/**
 * The quest details for a reader outside the Quests tab that needs them only from the moment `want` turns
 * true (the Factions tab's favorite stars: a row opened, or Favorites only on). Nothing is loaded before
 * that; after, the session's one copy, the same object every render. A failed load stays loading (the stars
 * wait; the Quests tab says why).
 */
export function useQuestIdDataWhen(want: boolean): QuestIdData {
  const data = useQuestDataWhen(want)
  return useMemo(() => (data === null ? NOT_LOADED : { loading: false, details: data.details }), [data])
}

/**
 * The quest data for a reader outside the Quests tab, loaded only from the moment `want` turns true (the Gaps tab's
 * Items, gapQuestGifts.ts); null until it lands, then the session's one copy. A failed load stays null.
 */
export function useQuestDataWhen(want: boolean): QuestTabData | null {
  const [data, setData] = useState<QuestTabData | null>(questDataNow)
  useEffect(() => {
    if (!want || data !== null) return
    let live = true
    loadQuestData().then(
      (d) => {
        if (live) setData(d)
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [want, data])
  return data
}
