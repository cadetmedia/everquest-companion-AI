// The "notable pickup" predicate (Task #53), shared by main and the renderer.
//
// It used to live only in features/loot/useNotablePickups.ts, but the event-log overlay's
// feed module (main-side) needs the SAME rule — a notable loot is a feed event. One
// definition, imported by both, so the strip and the feed can never disagree about what
// counts as notable.

import type { ExpansionId } from './expansions'
import type { ItemCraftRecipe, ItemKnowledge, ItemRecipeUse, ItemSoldBy } from './types'
import { tradeskillOf, type Tradeskill } from './tradeskills'
import type { Era } from './planner/era'

/** Is a knowledge record "notable" (worth flagging / listing)? Lore, quest-flagged, or used
 *  by at least one known quest. Everything else is ordinary vendor trash.
 *
 *  Tradeskill recipes deliberately do NOT make an item notable: this predicate drives the
 *  PUSH surfaces (the pickups strip, the event-log feed), and every bone chip / spider leg
 *  in the game is a recipe ingredient. Recipes answer "what is it for" on the PULL surfaces
 *  (the item dialog, the row tooltip) instead. */
export function isNotableKnowledge(k: ItemKnowledge): boolean {
  return k.lore || k.quest || k.questUses.length > 0
}

/** What a LIST ROW needs to know about an item, and nothing more: the icon and the badge facts.
 *  Asked for many names in one call (`items:marks`), answered off the committed DB, so a table of
 *  2,000 rows costs one round trip per paint instead of one full record per row. */
export interface ItemMarks {
  /** Explicit item-page flag, independent of a link from a quest guide. */
  questFlag?: true
  /** A wearable item or an item with a use effect should never get a cleanup suggestion. */
  equipment?: true
  iconId?: number
  lore: boolean
  quest: boolean
  /** How many known quests use it (the `quest` badge, and notability). */
  questUses: number
  /** Those quests by name, once each (the Bazaar's Quest search). */
  quests: string[]
  /** How many known recipes use it (the `tradeskill` badge). */
  recipes: number
  /** The tradeskills it is an ingredient of or made by, one spelling each (the Bazaar's Tradeskill filter). */
  tradeskills: Tradeskill[]
  /** The tradeskills that MAKE it, one spelling each; absent when no recipe of its own names one. */
  madeBy?: Tradeskill[]
  /** The page carries a crafting recipe, whatever it names (the Wish list's "Crafted" heading). */
  crafted?: true
  /** The stats block says NO DROP / NO TRADE (the Bazaar's keep rule). */
  noTrade: boolean
  /** The merchants the page says sell it (`|soldby`); absent when it lists none (the Factions tab's "buyable"). */
  soldBy?: ItemSoldBy[]
  /** Some recipe in the item data sources it "Bought" (not "Bought + Enchanted"): `boughtIngredientKeys`. */
  bought?: true
  /** The expansions it belongs to (`shared/itemEra.ts`), release order; absent when nothing names one (the Loot tab's era filter). */
  eras?: Era[]
  /** The releases it belongs to, side content too (`shared/itemEra.ts itemExpansions`); absent when nothing names one (the Loot tab's Era chip). */
  releases?: ExpansionId[]
}

const NO_TRADE = new Set(['no drop', 'no trade', 'nodrop'])

/** The tradeskills named, once each, in first-named order. */
function folded(skills: readonly (Tradeskill | undefined)[]): Tradeskill[] {
  return [...new Set(skills.filter((t): t is Tradeskill => t !== undefined))]
}

type MarkSource = Omit<ItemKnowledge, 'cached'>

function craftingMarks(k: MarkSource): Pick<ItemMarks, 'recipes' | 'tradeskills' | 'madeBy' | 'crafted'> {
  const skills = [...(k.recipes ?? []), ...(k.craftedBy ?? [])].map((r) => tradeskillOf(r.tradeskill))
  const madeBy = folded((k.craftedBy ?? []).map((r) => tradeskillOf(r.tradeskill)))
  return {
    recipes: k.recipes?.length ?? 0,
    tradeskills: folded(skills),
    ...(madeBy.length === 0 ? {} : { madeBy }),
    ...(k.playerCrafted === true ? { crafted: true as const } : {}),
  }
}

function itemFlags(stats: MarkSource['stats']): Pick<ItemMarks, 'questFlag' | 'equipment' | 'noTrade'> {
  return {
    ...(stats?.flags?.some(f => /^quest( item)?$/i.test(f)) ? { questFlag: true as const } : {}),
    ...(stats?.slot || stats?.skill || stats?.effects?.length ? { equipment: true as const } : {}),
    noTrade: (stats?.flags ?? []).some((f) => NO_TRADE.has(f.toLowerCase())),
  }
}

export function marksOf(k: MarkSource): ItemMarks {
  return {
    ...(k.iconId === undefined ? {} : { iconId: k.iconId }),
    lore: k.lore,
    quest: k.quest,
    ...itemFlags(k.stats),
    questUses: k.questUses.length,
    quests: [...new Set(k.questUses.map((u) => u.quest))],
    ...craftingMarks(k),
    ...(k.soldBy === undefined || k.soldBy.length === 0 ? {} : { soldBy: k.soldBy })
  }
}

const BOUGHT_WORD = /bought/i
const ENCHANTED_WORD = /enchanted/i

/** The ingredient names (as `keyOf` folds them) that some recipe sources "Bought" as they are, not
 *  "Bought + Enchanted" (shared/tradeskillMaterials.ts `wikiSaysBought`'s rule), over every record's own recipes. */
export function boughtIngredientKeys(records: Iterable<{ craftedBy?: readonly ItemCraftRecipe[] }>, keyOf: (name: string) => string): Set<string> {
  const out = new Set<string>()
  for (const r of records) {
    for (const ing of (r.craftedBy ?? []).flatMap((recipe) => recipe.ingredients)) {
      if ((ing.sources ?? []).some((w) => BOUGHT_WORD.test(w) && !ENCHANTED_WORD.test(w))) out.add(keyOf(ing.name))
    }
  }
  return out
}

/** The same rule as `isNotableKnowledge`, read off the marks. */
export function isNotableMarks(m: ItemMarks): boolean {
  return m.lore || m.quest || m.questUses > 0
}

/** ONE spelling of a recipe use: `Gnome Kabobs (Baking 56)`. Degrades as the page does —
 *  no tradeskill / no trivial simply drops out, never a guess. */
export function recipeUseLabel(r: ItemRecipeUse): string {
  const inner = [r.tradeskill, r.trivial != null ? String(r.trivial) : null].filter(Boolean).join(' ')
  return inner ? `${r.recipe} (${inner})` : r.recipe
}

/** One way the item is made, in the Loot page's words, and the tradeskill those words name. */
export interface CraftedPart {
  /** `Baking 56 (Oven)` */
  label: string
  /** Absent when the wiki's word names no tradeskill ("Non-Tradeskill", a quest's name). */
  tradeskill?: Tradeskill
}

/** How the item is made, one part per recipe that says anything; `[]` when the page stated none. */
export function craftedByParts(k: ItemKnowledge): CraftedPart[] {
  const parts: CraftedPart[] = []
  for (const c of k.craftedBy ?? []) {
    const head = [c.tradeskill, c.trivial != null ? String(c.trivial) : null].filter(Boolean).join(' ')
    const label = c.container ? `${head} (${c.container})` : head
    if (label === '') continue
    const tradeskill = tradeskillOf(c.tradeskill)
    parts.push({ label, ...(tradeskill === undefined ? {} : { tradeskill }) })
  }
  return parts
}

/** ONE spelling of "how this item is made": `Baking 56 (Oven)`, joined with ` · ` across
 *  recipes, or the prose fallback. Undefined when the page said nothing. */
export function craftedByLabel(k: ItemKnowledge): string | undefined {
  const made = craftedByParts(k).map((p) => p.label)
  if (made.length > 0) return made.join(' · ')
  return k.craftedNote
}
