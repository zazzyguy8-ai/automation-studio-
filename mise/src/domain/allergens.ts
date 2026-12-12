/**
 * Allergens, under Regulation (EU) 1169/2011.
 *
 * Article 44 makes declaration of the fourteen Annex II allergens mandatory for
 * non-prepacked food, which is what a restaurant serves. Member states choose
 * the method -- printed on the menu, in an adjacent sheet, or given on request
 * with a written notice that it is available -- but not whether.
 *
 * This module exists because a costing system already holds the only data an
 * allergen declaration needs: which ingredients are in which dish. Deriving the
 * declaration from the recipe tree means it cannot drift from the kitchen the
 * way a separately maintained allergen folder always does.
 *
 * One rule governs everything here, and it is not a style preference:
 *
 *   SILENCE IS NOT ABSENCE.
 *
 * An ingredient nobody has checked is "unknown", never "free from". A system
 * that treats a missing record as a clean result will, on the day somebody adds
 * an ingredient and forgets its spec sheet, print "no allergens" over a dish
 * containing hazelnut. So a declaration is produced only when every ingredient
 * in the tree has been reviewed against a source, and is otherwise withheld
 * with the specific ingredients named.
 *
 * This is a kitchen tool, not legal advice, and it does not remove the
 * operator's duty to verify against supplier specifications.
 */

export const ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soybeans', 'milk',
  'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
] as const;

export type AllergenKey = (typeof ALLERGENS)[number];

export interface AllergenMeta {
  /** Annex II position. Slovak and Czech menus print these numbers. */
  readonly number: number;
  readonly en: string;
  readonly sk: string;
  /**
   * Annex II requires the specific source to be named, not just the group:
   * "contains wheat", not "contains gluten". These are the permitted sources.
   */
  readonly sources?: readonly { readonly key: string; readonly en: string; readonly sk: string }[];
  readonly note?: string;
}

export const ALLERGEN_META: Record<AllergenKey, AllergenMeta> = {
  gluten: {
    number: 1,
    en: 'Cereals containing gluten',
    sk: 'Obilniny obsahujúce lepok',
    sources: [
      { key: 'wheat', en: 'wheat', sk: 'pšenica' },
      { key: 'rye', en: 'rye', sk: 'raž' },
      { key: 'barley', en: 'barley', sk: 'jačmeň' },
      { key: 'oats', en: 'oats', sk: 'ovos' },
      { key: 'spelt', en: 'spelt', sk: 'špalda' },
      { key: 'kamut', en: 'kamut', sk: 'kamut' },
    ],
  },
  crustaceans: { number: 2, en: 'Crustaceans', sk: 'Kôrovce' },
  eggs: { number: 3, en: 'Eggs', sk: 'Vajcia' },
  fish: { number: 4, en: 'Fish', sk: 'Ryby' },
  peanuts: { number: 5, en: 'Peanuts', sk: 'Arašidy' },
  soybeans: { number: 6, en: 'Soybeans', sk: 'Sójové zrná' },
  milk: { number: 7, en: 'Milk', sk: 'Mlieko' },
  nuts: {
    number: 8,
    en: 'Tree nuts',
    sk: 'Orechy',
    sources: [
      { key: 'almond', en: 'almond', sk: 'mandle' },
      { key: 'hazelnut', en: 'hazelnut', sk: 'lieskové orechy' },
      { key: 'walnut', en: 'walnut', sk: 'vlašské orechy' },
      { key: 'cashew', en: 'cashew', sk: 'kešu' },
      { key: 'pecan', en: 'pecan', sk: 'pekanové orechy' },
      { key: 'brazil', en: 'Brazil nut', sk: 'para orechy' },
      { key: 'pistachio', en: 'pistachio', sk: 'pistácie' },
      { key: 'macadamia', en: 'macadamia', sk: 'makadámiové orechy' },
    ],
  },
  celery: { number: 9, en: 'Celery', sk: 'Zeler' },
  mustard: { number: 10, en: 'Mustard', sk: 'Horčica' },
  sesame: { number: 11, en: 'Sesame seeds', sk: 'Sezamové semená' },
  sulphites: {
    number: 12,
    en: 'Sulphur dioxide and sulphites',
    sk: 'Oxid siričitý a siričitany',
    note: 'Declarable above 10 mg/kg or 10 mg/l, expressed as total SO2.',
  },
  lupin: { number: 13, en: 'Lupin', sk: 'Vlčí bôb' },
  molluscs: { number: 14, en: 'Molluscs', sk: 'Mäkkýše' },
};

export function isAllergenKey(value: string): value is AllergenKey {
  return (ALLERGENS as readonly string[]).includes(value);
}

/**
 * A positive statement about one allergen in one ingredient.
 *
 * 'contains' is in the product. 'may_contain' is cross-contamination declared
 * by the supplier -- a distinct claim that must neither be promoted to
 * 'contains' (which would make half a menu undeliverable) nor dropped (which
 * is the claim the guest most needs).
 */
export interface AllergenEntry {
  readonly allergen: AllergenKey;
  readonly status: 'contains' | 'may_contain';
  /** The Annex II source, where the group requires naming one. */
  readonly source?: string;
}

/**
 * What is known about one ingredient.
 *
 * Only positive statements are stored. Absence is expressed by `reviewed`: a
 * human checked this ingredient against a named source and the entries below
 * are complete. Without `reviewed`, every allergen not listed is UNKNOWN, not
 * absent -- which is the whole point of this module.
 */
export interface AllergenProfile {
  readonly entries: readonly AllergenEntry[];
  readonly reviewed?: {
    readonly at: string;
    readonly by: string;
    /** "supplier spec sheet 2026-03", "packaging label", "EU compositional rule". */
    readonly source: string;
  };
}

export const UNREVIEWED: AllergenProfile = { entries: [] };

export function reviewedProfile(
  entries: readonly AllergenEntry[],
  by: string,
  source: string,
  at = new Date().toISOString(),
): AllergenProfile {
  return { entries, reviewed: { at, by, source } };
}

/** One ingredient's contribution to a dish, as the walker reports it. */
export interface AllergenContribution {
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly profile: AllergenProfile;
  /** The chain of recipes the ingredient was reached through. */
  readonly via: readonly string[];
}

/** A recipe in the tree that no human has signed off. */
export interface UnconfirmedRecipe {
  readonly id: string;
  readonly name: string;
}

export interface DerivedAllergens {
  /** Present in the dish. Keys are sorted by Annex II number. */
  readonly contains: readonly AllergenKey[];
  /** Declared cross-contamination risk, kept separate from `contains`. */
  readonly mayContain: readonly AllergenKey[];
  /** Named CONFIRMED sources per allergen, for "contains wheat" rather than "contains gluten". */
  readonly sources: Readonly<Record<string, readonly string[]>>;
  /**
   * Named sources per allergen that are only a declared trace risk.
   *
   * Kept apart from `sources` because the two make different promises. Walnuts
   * that a supplier packs on a line also handling hazelnuts contain walnut and
   * may contain hazelnut; printing both inside one "contains" line tells a
   * hazelnut-allergic guest something the supplier never said.
   */
  readonly traceSources: Readonly<Record<string, readonly string[]>>;
  /** Which ingredient put each allergen in the dish. The audit trail. */
  readonly attribution: Readonly<Record<string, readonly string[]>>;
  /** Ingredients nobody has reviewed. While this is non-empty, nothing is safe to publish. */
  readonly unreviewed: readonly { id: string; name: string; via: readonly string[] }[];
  /**
   * Recipes in this dish's tree that no human has confirmed.
   *
   * A recipe drafted by a model is a proposal about what is in a dish. It may
   * be a good one, and it is still not a basis for telling someone with a nut
   * allergy what they can eat. An unconfirmed recipe blocks the declaration
   * exactly as an unreviewed ingredient does.
   */
  readonly unconfirmedRecipes: readonly UnconfirmedRecipe[];
  /**
   * True only when every ingredient carries a review AND every recipe in the
   * tree has been confirmed by a person.
   */
  readonly complete: boolean;
}

/**
 * Fold a dish's ingredient contributions into one derived result.
 *
 * The caller walks the recipe tree and hands over every leaf ingredient,
 * including those reached through sub-recipes -- a ragu inside a lasagne
 * contributes its celery to the lasagne.
 */
export function deriveAllergens(
  contributions: readonly AllergenContribution[],
  unconfirmedRecipes: readonly UnconfirmedRecipe[] = [],
): DerivedAllergens {
  const contains = new Set<AllergenKey>();
  const mayContain = new Set<AllergenKey>();
  const sources = new Map<string, Set<string>>();
  const traceSources = new Map<string, Set<string>>();
  const attribution = new Map<string, Set<string>>();
  const unreviewed: { id: string; name: string; via: readonly string[] }[] = [];
  const seenUnreviewed = new Set<string>();

  for (const c of contributions) {
    if (!c.profile.reviewed && !seenUnreviewed.has(c.ingredientId)) {
      seenUnreviewed.add(c.ingredientId);
      unreviewed.push({ id: c.ingredientId, name: c.ingredientName, via: c.via });
    }
    for (const e of c.profile.entries) {
      if (e.status === 'contains') contains.add(e.allergen);
      else mayContain.add(e.allergen);

      if (e.source) {
        const into = e.status === 'contains' ? sources : traceSources;
        const set = into.get(e.allergen) ?? new Set<string>();
        set.add(e.source);
        into.set(e.allergen, set);
      }
      const who = attribution.get(e.allergen) ?? new Set<string>();
      who.add(c.ingredientName);
      attribution.set(e.allergen, who);
    }
  }

  // A source confirmed present is no longer a trace risk.
  for (const [allergen, set] of traceSources) {
    for (const confirmed of sources.get(allergen) ?? []) set.delete(confirmed);
    if (set.size === 0) traceSources.delete(allergen);
  }

  // An allergen that is definitely present outranks the same allergen flagged
  // only as a trace risk: reporting both would be noise on the menu. The
  // exception is a trace source the dish does NOT confirm -- walnuts that may
  // carry hazelnut are "contains tree nuts (walnut), may contain traces of
  // tree nuts (hazelnut)", and collapsing that loses the warning a
  // hazelnut-allergic guest needs.
  for (const a of contains) {
    if (!traceSources.has(a)) mayContain.delete(a);
  }

  const uniqueUnconfirmed = [
    ...new Map(unconfirmedRecipes.map((r) => [r.id, r])).values(),
  ];

  return {
    contains: sortByAnnex([...contains]),
    mayContain: sortByAnnex([...mayContain]),
    sources: Object.fromEntries([...sources].map(([k, v]) => [k, [...v].sort()])),
    traceSources: Object.fromEntries([...traceSources].map(([k, v]) => [k, [...v].sort()])),
    attribution: Object.fromEntries([...attribution].map(([k, v]) => [k, [...v].sort()])),
    unreviewed,
    unconfirmedRecipes: uniqueUnconfirmed,
    complete: unreviewed.length === 0 && uniqueUnconfirmed.length === 0,
  };
}

function sortByAnnex(keys: AllergenKey[]): AllergenKey[] {
  return keys.sort((a, b) => ALLERGEN_META[a].number - ALLERGEN_META[b].number);
}

export type Declaration =
  | {
      readonly ok: true;
      /** "1, 3, 7" -- the Slovak and Czech menu convention. */
      readonly numbers: string;
      readonly line: string;
      readonly mayContainLine?: string;
      readonly allergens: readonly AllergenKey[];
    }
  | {
      readonly ok: false;
      readonly reason: string;
      /** The exact ingredients a human has to check. */
      readonly blockedBy: readonly { id: string; name: string; via: readonly string[] }[];
    };

/**
 * Produce a menu declaration, or refuse and say which ingredients are blocking
 * it.
 *
 * There is deliberately no option to render a declaration from incomplete data,
 * not even a flagged or draft one. A printed allergen line is read by somebody
 * deciding whether a dish can hurt them; a draft that reaches a menu is
 * indistinguishable from a final one.
 */
export function menuDeclaration(
  derived: DerivedAllergens,
  lang: 'sk' | 'en' = 'sk',
): Declaration {
  if (derived.unconfirmedRecipes.length > 0) {
    const names = derived.unconfirmedRecipes.map((r) => r.name).join(', ');
    return {
      ok: false,
      reason:
        `${derived.unconfirmedRecipes.length} recipe(s) in this dish have not been confirmed by a person: ${names}. ` +
        'A drafted recipe is a proposal about what is in the dish, and is not a basis for an allergen declaration.',
      blockedBy: derived.unconfirmedRecipes.map((r) => ({ id: r.id, name: r.name, via: [] })),
    };
  }

  if (!derived.complete) {
    const names = derived.unreviewed.map((u) => u.name).join(', ');
    return {
      ok: false,
      reason:
        `${derived.unreviewed.length} ingredient(s) have no confirmed allergen source: ${names}. ` +
        'A declaration is withheld until each is checked against a supplier specification.',
      blockedBy: derived.unreviewed,
    };
  }

  const numbers = derived.contains.map((a) => ALLERGEN_META[a].number).join(', ');
  const named = derived.contains.map((a) => describeAllergen(a, derived.sources[a], lang));

  const line = derived.contains.length === 0
    ? (lang === 'sk'
        ? 'Neobsahuje žiadny z 14 alergénov podľa prílohy II.'
        : 'Contains none of the 14 Annex II allergens.')
    : (lang === 'sk'
        ? `Obsahuje: ${named.join(', ')}.`
        : `Contains: ${named.join(', ')}.`);

  const mayContainLine = derived.mayContain.length > 0
    ? (lang === 'sk'
        ? `Môže obsahovať stopy: ${derived.mayContain.map((a) => describeAllergen(a, derived.traceSources[a], lang)).join(', ')}.`
        : `May contain traces of: ${derived.mayContain.map((a) => describeAllergen(a, derived.traceSources[a], lang)).join(', ')}.`)
    : undefined;

  return mayContainLine
    ? { ok: true, numbers, line, mayContainLine, allergens: derived.contains }
    : { ok: true, numbers, line, allergens: derived.contains };
}

/** "gluten (wheat)" rather than a bare group name, as Annex II requires. */
export function describeAllergen(
  key: AllergenKey,
  sources: readonly string[] | undefined,
  lang: 'sk' | 'en' = 'sk',
): string {
  const meta = ALLERGEN_META[key];
  const base = lang === 'sk' ? meta.sk.toLowerCase() : meta.en.toLowerCase();
  if (!sources || sources.length === 0 || !meta.sources) return base;
  const labels = sources.map((s) => {
    const found = meta.sources!.find((x) => x.key === s);
    return found ? (lang === 'sk' ? found.sk : found.en) : s;
  });
  return `${base} (${labels.join(', ')})`;
}

/**
 * Does this dish suit a guest avoiding these allergens?
 *
 * Returns 'no' when present, 'unsafe_to_say' when the data is incomplete, and
 * 'yes' only on a complete review. The middle answer is the one that matters:
 * a waiter asking this question needs "I cannot tell you" to be a possible
 * reply, because the alternative is a confident wrong one.
 */
export function suitableFor(
  derived: DerivedAllergens,
  avoiding: readonly AllergenKey[],
): { verdict: 'yes' | 'no' | 'unsafe_to_say'; because: string } {
  const hits = avoiding.filter((a) => derived.contains.includes(a));
  if (hits.length > 0) {
    return {
      verdict: 'no',
      because: `contains ${hits.map((h) => ALLERGEN_META[h].en.toLowerCase()).join(', ')}`,
    };
  }
  if (derived.unconfirmedRecipes.length > 0) {
    return {
      verdict: 'unsafe_to_say',
      because: `${derived.unconfirmedRecipes.length} recipe(s) not yet confirmed by a person: ${derived.unconfirmedRecipes.map((r) => r.name).join(', ')}`,
    };
  }
  if (!derived.complete) {
    return {
      verdict: 'unsafe_to_say',
      because: `${derived.unreviewed.length} ingredient(s) unverified: ${derived.unreviewed.map((u) => u.name).join(', ')}`,
    };
  }
  const traces = avoiding.filter((a) => derived.mayContain.includes(a));
  if (traces.length > 0) {
    return {
      verdict: 'unsafe_to_say',
      because: `supplier declares possible traces of ${traces.map((t) => ALLERGEN_META[t].en.toLowerCase()).join(', ')}`,
    };
  }
  return { verdict: 'yes', because: 'every ingredient reviewed, none of the named allergens present' };
}
