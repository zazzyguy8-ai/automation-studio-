/**
 * Units.
 *
 * Every silent corruption in a food-costing system enters here. A supplier
 * writes "6x800g" on an invoice, somebody books it as 6 units, and from then on
 * every recipe drawing on that item is costed against one one-hundred-and-
 * sixty-sixth of the truth -- while the food-cost percentage it produces still
 * looks plausible. So this module has one rule:
 *
 *   it converts what it can prove, and refuses the rest by name.
 *
 * There is no fallback that assumes 1 ml = 1 g, no default pack size, and no
 * "probably kilograms". Anything unprovable comes back as a typed refusal
 * carrying the reason and what it would need, which the UI turns into one
 * question for a human.
 */

/** The three canonical dimensions. Everything resolves to one of these. */
export type BaseUnit = 'g' | 'ml' | 'ea';

export interface Quantity {
  readonly value: number;
  readonly unit: BaseUnit;
  /**
   * The natural unit this count came in, when unit is 'ea' and the thing
   * counted is not a discrete item: 'bunch', 'head', 'clove'. Kept because
   * "3 bunches" needs a different question than "3 eggs" to become grams.
   */
  readonly natural?: string;
}

export function quantity(value: number, unit: BaseUnit, natural?: string): Quantity {
  if (!Number.isFinite(value)) throw new RangeError(`not a finite quantity: ${value}`);
  return natural ? { value, unit, natural } : { value, unit };
}

/** Multiplier from a written unit to its canonical base unit. */
const MASS: Record<string, number> = {
  mg: 0.001,
  g: 1, gr: 1, gram: 1, grams: 1, gramm: 1, gramov: 1, gramy: 1,
  // Dekagram: 10 g. Standard in Slovak, Czech, Austrian and Hungarian
  // recipe and deli practice ("20 dkg salami"). Reading it as 1 g or as
  // 100 g is a 10x costing error in either direction, so it is explicit.
  dkg: 10, dag: 10, deka: 10,
  hg: 100,
  kg: 1000, kilo: 1000, kilos: 1000, kilogram: 1000, kilograms: 1000, kilogramov: 1000,
  t: 1_000_000, tonne: 1_000_000, tonnes: 1_000_000, ton: 1_000_000,
  lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
  oz: 28.349523125, ounce: 28.349523125, ounces: 28.349523125,
};

const VOLUME: Record<string, number> = {
  ml: 1, mls: 1, milliliter: 1, millilitre: 1, mililiter: 1, ccm: 1, cc: 1,
  cl: 10, centiliter: 10, centilitre: 10,
  // Decilitre: 100 ml. Everyday measure across central Europe and the Nordics.
  dl: 100, deciliter: 100, decilitre: 100,
  l: 1000, lt: 1000, ltr: 1000, liter: 1000, litre: 1000, liters: 1000, litres: 1000, litrov: 1000,
  hl: 100_000,
};

/** Words that mean "one discrete item" and carry no size information. */
const COUNT = new Set([
  'ea', 'each', 'unit', 'units', 'pc', 'pcs', 'piece', 'pieces',
  'ks', 'kus', 'kusy', 'kusov',           // Slovak / Czech
  'stk', 'stck', 'stuck', 'stueck',       // German
  'st', 'styk', 'szt',                    // Nordic / Polish
  'db',                                   // Hungarian
]);

/**
 * Units that count something whose weight is a property of the ingredient,
 * not of the unit. A bunch of parsley and a bunch of bananas share no mass.
 * These are counted, never converted, until somebody states the weight.
 */
const NATURAL = new Set([
  'bunch', 'bunches', 'bund', 'zviazok', 'svazek', 'viazanica',
  'head', 'heads', 'hlavka', 'kopf',
  'clove', 'cloves', 'strucik',
  'sprig', 'sprigs', 'leaf', 'leaves', 'slice', 'slices', 'stick', 'sticks',
  'portion', 'portions', 'serving', 'servings',
  'punnet', 'punnets', 'tray', 'trays', 'crate', 'crates',
  'loaf', 'loaves', 'fillet', 'fillets',
]);

/**
 * Packaging nouns. Noise when they wrap a metric amount ("case 6x1kg"), and a
 * natural count unit when they stand alone ("1 case" tells you nothing).
 */
const PACKAGING = new Set([
  'case', 'cases', 'box', 'boxes', 'carton', 'cartons', 'ctn',
  'bag', 'bags', 'sack', 'sacks', 'pack', 'packs', 'packet', 'packets',
  'bal', 'balenie', 'krt', 'kartn', 'karton',
  'tin', 'tins', 'can', 'cans', 'jar', 'jars', 'bottle', 'bottles',
  'tub', 'tubs', 'pot', 'pots', 'net', 'nets', 'roll', 'rolls',
  'kanister', 'kanyster', 'vedro', 'flasa',
]);

export type UnitLookup =
  | { kind: 'mass'; factor: number }
  | { kind: 'volume'; factor: number }
  | { kind: 'count' }
  | { kind: 'natural'; natural: string }
  | { kind: 'packaging'; word: string }
  | { kind: 'unknown' };

/** Strip diacritics so "hlávka" and "kartón" match their ASCII keys. */
function fold(word: string): string {
  return word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function lookupUnit(raw: string): UnitLookup {
  const w = fold(raw).replace(/\.$/, '');
  if (w in MASS) return { kind: 'mass', factor: MASS[w]! };
  if (w in VOLUME) return { kind: 'volume', factor: VOLUME[w]! };
  if (COUNT.has(w)) return { kind: 'count' };
  if (NATURAL.has(w)) return { kind: 'natural', natural: singular(w) };
  if (PACKAGING.has(w)) return { kind: 'packaging', word: singular(w) };
  return { kind: 'unknown' };
}

function singular(w: string): string {
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ves')) return `${w.slice(0, -3)}f`;
  if (w.endsWith('es') && /(sh|ch|s|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/**
 * Read a European or Anglo decimal. Supplier documents in this market mix both
 * conventions, sometimes on the same invoice.
 *
 *   "1.234,56" -> 1234.56   (dot groups, comma decimal)
 *   "1,234.56" -> 1234.56   (comma groups, dot decimal)
 *   "2,5"      -> 2.5       (lone comma is a decimal separator here)
 *   "1.500"    -> 1500      (a lone dot before exactly three digits is a group
 *                            separator: 1.500 kg of flour is a sack, not 1.5)
 */
export function parseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, '');
  if (!trimmed || !/[0-9]/.test(trimmed)) return null;
  // A leading sign is part of the number. Credit notes, returns and negative
  // variances are all negative, and a reader that cannot see a minus silently
  // drops every credit line on an invoice.
  const signMatch = /^([+-])/.exec(trimmed);
  const sign = signMatch?.[1] === '-' ? -1 : 1;
  const s = signMatch ? trimmed.slice(1) : trimmed;
  if (!s || !/^[0-9.,]+$/.test(s)) return null;

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  let normalised: string;

  if (hasDot && hasComma) {
    normalised = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (hasComma) {
    const parts = s.split(',');
    normalised = parts.length === 2 && parts[1]!.length === 3 && parts[0]!.length >= 1 && /^[0-9]+$/.test(parts[0]!) && parts[0]!.length <= 3 && parts[0] !== '0'
      ? s.replace(',', '')          // 1,500 -> 1500
      : s.replace(/,/g, '.');       // 2,5 -> 2.5
  } else if (hasDot) {
    const parts = s.split('.');
    normalised = parts.length === 2 && parts[1]!.length === 3 && parts[0] !== '0'
      ? s.replace('.', '')          // 1.500 -> 1500
      : s;
  } else {
    normalised = s;
  }

  const n = Number(normalised);
  return Number.isFinite(n) ? sign * n : null;
}

export interface Pack {
  /** How many sub-packs the outer unit contains. 1 when it is not a multipack. */
  readonly packs: number;
  /** The content of one sub-pack. */
  readonly perPack: Quantity;
  /** packs x perPack, in the base unit. What a price divides into. */
  readonly total: Quantity;
}

export type PackParse =
  | ({ ok: true } & Pack)
  | { ok: false; reason: string; needs: 'unit' | 'weight' | 'review'; input: string };

/**
 * Turn a supplier's pack description into a provable total quantity.
 *
 * Handles "5kg", "6x800g", "2,5 l", "12 ks", "case 6 x 1 kg", "1 bunch",
 * "4x5l kanister". Refuses a bare number, an unrecognised unit, and anything
 * whose size depends on the ingredient rather than the pack.
 */
export function parsePack(input: string): PackParse {
  const cleaned = input
    .toLowerCase()
    .replace(/[×∗*]/g, 'x')
    .replace(/[()\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { ok: false, reason: 'empty pack description', needs: 'review', input };
  }

  // Tokenise into numbers, unit words and separators.
  const tokens = cleaned.match(/[0-9][0-9.,]*|[a-zà-ſ]+|x/g) ?? [];
  if (tokens.length === 0) {
    return { ok: false, reason: `nothing readable in "${input}"`, needs: 'review', input };
  }

  // Collect (number, unit) pairs, treating a lone "x" as a multiplier.
  const numbers: number[] = [];
  let measure: { kind: 'mass' | 'volume'; factor: number; word: string } | null = null;
  let countish: { kind: 'count' } | { kind: 'natural'; natural: string } | null = null;
  let packagingWord: string | null = null;
  const unknownWords: string[] = [];

  for (const tok of tokens) {
    if (tok === 'x') continue;
    const n = parseNumber(tok);
    if (n !== null && /^[0-9]/.test(tok)) {
      numbers.push(n);
      continue;
    }
    const u = lookupUnit(tok);
    switch (u.kind) {
      case 'mass':
      case 'volume':
        // A second, different measure unit in one spec is a genuine ambiguity
        // ("1 l 500 g"), not something to silently pick a winner from.
        if (measure && measure.kind !== u.kind) {
          return {
            ok: false,
            reason: `two different measures in "${input}" (${measure.word} and ${tok})`,
            needs: 'review',
            input,
          };
        }
        measure = { kind: u.kind, factor: u.factor, word: tok };
        break;
      case 'count':
        countish = { kind: 'count' };
        break;
      case 'natural':
        countish = { kind: 'natural', natural: u.natural };
        break;
      case 'packaging':
        packagingWord = u.word;
        break;
      case 'unknown':
        unknownWords.push(tok);
        break;
    }
  }

  const base: BaseUnit | null = measure ? (measure.kind === 'mass' ? 'g' : 'ml') : null;

  // A measurable spec: the last number is the content, earlier numbers multiply.
  if (measure && base) {
    if (numbers.length === 0) {
      return {
        ok: false,
        reason: `"${input}" names ${measure.word} but no amount`,
        needs: 'review',
        input,
      };
    }
    const per = numbers[numbers.length - 1]!;
    const packs = numbers.slice(0, -1).reduce((a, b) => a * b, 1);
    if (per <= 0 || packs <= 0) {
      return { ok: false, reason: `non-positive amount in "${input}"`, needs: 'review', input };
    }
    const perPack = quantity(round6(per * measure.factor), base);
    return {
      ok: true,
      packs,
      perPack,
      total: quantity(round6(perPack.value * packs), base),
    };
  }

  // A natural unit: countable, but its mass is a property of the ingredient.
  if (countish?.kind === 'natural') {
    const count = numbers.length ? numbers.reduce((a, b) => a * b, 1) : 1;
    return {
      ok: true,
      packs: 1,
      perPack: quantity(count, 'ea', countish.natural),
      total: quantity(count, 'ea', countish.natural),
    };
  }

  // Discrete items.
  if (countish?.kind === 'count') {
    if (numbers.length === 0) {
      return { ok: false, reason: `"${input}" counts nothing`, needs: 'review', input };
    }
    const count = numbers.reduce((a, b) => a * b, 1);
    if (count <= 0) {
      return { ok: false, reason: `non-positive count in "${input}"`, needs: 'review', input };
    }
    return { ok: true, packs: 1, perPack: quantity(count, 'ea'), total: quantity(count, 'ea') };
  }

  // Packaging alone: "1 case", "2 bags". Countable, size unknown.
  if (packagingWord) {
    const count = numbers.length ? numbers.reduce((a, b) => a * b, 1) : 1;
    return {
      ok: false,
      reason: `"${input}" is ${count} ${packagingWord}${count === 1 ? '' : 's'} with no stated content`,
      needs: 'weight',
      input,
    };
  }

  if (unknownWords.length > 0) {
    return {
      ok: false,
      reason: `unrecognised unit "${unknownWords.join(' ')}" in "${input}"`,
      needs: 'unit',
      input,
    };
  }

  // Only numbers. Deliberately refused: a bare "5" is the single most common
  // way a pack size gets silently misread.
  return {
    ok: false,
    reason: `"${input}" has an amount but no unit`,
    needs: 'unit',
    input,
  };
}

/** Properties of an ingredient that let a refused conversion go through. */
export interface ConversionContext {
  /** Grams per millilitre. Required for any mass <-> volume conversion. */
  readonly densityGPerMl?: number;
  /** Grams of one countable item, or of one natural unit (one bunch, one head). */
  readonly unitWeightG?: number;
  /** For messages. */
  readonly label?: string;
}

export type Conversion =
  | { ok: true; quantity: Quantity }
  | { ok: false; reason: string; needs: 'density' | 'unit_weight'; from: BaseUnit; to: BaseUnit };

/**
 * Convert between base units. Mass and volume are different dimensions: the
 * conversion needs the ingredient's density and is refused without it. Water
 * is 1.0 g/ml, olive oil 0.91, honey 1.42 -- assuming 1:1 understates honey by
 * 42%, which is a costing error nobody ever finds by looking at a total.
 */
export function convert(q: Quantity, to: BaseUnit, ctx: ConversionContext = {}): Conversion {
  if (q.unit === to) return { ok: true, quantity: q };
  const what = ctx.label ? ` for ${ctx.label}` : '';

  if ((q.unit === 'g' && to === 'ml') || (q.unit === 'ml' && to === 'g')) {
    const d = ctx.densityGPerMl;
    if (d === undefined) {
      return {
        ok: false,
        reason: `cannot convert ${q.unit} to ${to}${what} without a density`,
        needs: 'density',
        from: q.unit,
        to,
      };
    }
    if (!(d > 0) || !Number.isFinite(d)) {
      return {
        ok: false,
        reason: `density${what} must be a positive number, got ${d}`,
        needs: 'density',
        from: q.unit,
        to,
      };
    }
    const value = q.unit === 'ml' ? q.value * d : q.value / d;
    return { ok: true, quantity: quantity(round6(value), to) };
  }

  // Count <-> measure. Needs the weight of one item or one natural unit.
  const w = ctx.unitWeightG;
  const naming = q.natural ? `one ${q.natural}` : 'one unit';
  if (w === undefined) {
    return {
      ok: false,
      reason: `cannot convert ${q.unit} to ${to}${what} without the weight of ${naming}`,
      needs: 'unit_weight',
      from: q.unit,
      to,
    };
  }
  if (!(w > 0) || !Number.isFinite(w)) {
    return {
      ok: false,
      reason: `weight of ${naming}${what} must be a positive number, got ${w}`,
      needs: 'unit_weight',
      from: q.unit,
      to,
    };
  }

  if (q.unit === 'ea') {
    const grams = q.value * w;
    if (to === 'g') return { ok: true, quantity: quantity(round6(grams), 'g') };
    return convert(quantity(round6(grams), 'g'), 'ml', ctx);
  }

  // measure -> ea
  const asGrams = q.unit === 'g' ? { ok: true as const, quantity: q } : convert(q, 'g', ctx);
  if (!asGrams.ok) return asGrams;
  return { ok: true, quantity: quantity(round6(asGrams.quantity.value / w), 'ea') };
}

/** Six decimal places: enough for a milligram, short of float noise. */
function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function pluralise(word: string, count: number): string {
  if (count === 1) return word;
  if (/(s|sh|ch|x|z)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/f$/.test(word)) return `${word.slice(0, -1)}ves`;
  return `${word}s`;
}

export function formatQuantity(q: Quantity): string {
  if (q.unit === 'ea') {
    const name = q.natural ?? 'unit';
    return `${trim(q.value)} ${pluralise(name, q.value)}`;
  }
  if (q.unit === 'g') {
    return q.value >= 1000 ? `${trim(q.value / 1000)} kg` : `${trim(q.value)} g`;
  }
  return q.value >= 1000 ? `${trim(q.value / 1000)} l` : `${trim(q.value)} ml`;
}

function trim(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}
