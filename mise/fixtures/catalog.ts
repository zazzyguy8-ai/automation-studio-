import type { Ingredient, Recipe, Restaurant, Supplier } from '../src/catalog/types.js';
import type { AllergenEntry, AllergenKey, AllergenProfile } from '../src/domain/allergens.js';
import { reviewedProfile, UNREVIEWED } from '../src/domain/allergens.js';
import { eur } from '../src/domain/money.js';
import type { BaseUnit } from '../src/domain/units.js';

/**
 * Bistro Podhradie -- a fictional 60-cover bistro below Bratislava castle.
 *
 * The catalogue is chosen to exercise every path that breaks real costing
 * systems rather than to look tidy: bone-in poultry that trims to two thirds,
 * herbs bought by the bunch and used by the gram, liquids where a gram and a
 * millilitre differ by 42%, cheese available from two suppliers at two prices,
 * a sub-recipe nested inside another sub-recipe, and two ingredients whose
 * allergen status has never been checked -- which is what blocks a dish from
 * being declarable, exactly as it should.
 */

const CHEF = 'chef';
const SPEC = 'supplier specification sheet';

function contains(...keys: (AllergenKey | [AllergenKey, string])[]): AllergenEntry[] {
  return keys.map((k) =>
    Array.isArray(k)
      ? { allergen: k[0], status: 'contains' as const, source: k[1] }
      : { allergen: k, status: 'contains' as const },
  );
}

function reviewed(...keys: (AllergenKey | [AllergenKey, string])[]): AllergenProfile {
  return reviewedProfile(contains(...keys), CHEF, SPEC, '2026-09-01T09:00:00.000Z');
}

interface IngOpts {
  density?: number;
  unitWeightG?: number;
  yieldFactor?: number;
  allergens?: AllergenProfile;
}

function ing(
  id: string,
  name: string,
  category: string,
  baseUnit: BaseUnit,
  opts: IngOpts = {},
): Ingredient {
  return {
    id,
    name,
    category,
    baseUnit,
    ...(opts.density !== undefined ? { densityGPerMl: opts.density } : {}),
    ...(opts.unitWeightG !== undefined ? { unitWeightG: opts.unitWeightG } : {}),
    ...(opts.yieldFactor !== undefined ? { yieldFactor: opts.yieldFactor } : {}),
    allergens: opts.allergens ?? reviewed(),
    provenance: { kind: 'seed' },
  };
}

export const RESTAURANT: Restaurant = {
  id: 'podhradie',
  name: 'Bistro Podhradie',
  country: 'SK',
  currency: 'EUR',
  // Slovak VAT on restaurant food services. Rates move; this is configuration,
  // not a constant, and must be confirmed against the current law per venue.
  defaultVatRate: 0.19,
  targetFoodCostRatio: 0.30,
};

export const SUPPLIERS: Supplier[] = [
  { id: 'sup-bidfood', name: 'Bidfood Slovakia', country: 'SK' },
  { id: 'sup-metro', name: 'METRO Cash & Carry', country: 'SK' },
  { id: 'sup-maso', name: 'Mäso Zemplín (butcher)', country: 'SK' },
  { id: 'sup-zelovoc', name: 'Zelovoc Miletičova (produce)', country: 'SK' },
  { id: 'sup-pekaren', name: 'Pekáreň Vajnory (bakery)', country: 'SK' },
];

export const INGREDIENTS: Ingredient[] = [
  // --- Meat and fish. Yields are the whole point of this block. ---
  ing('chicken-thigh', 'Chicken thigh, bone-in', 'meat', 'g', { yieldFactor: 0.68 }),
  ing('pork-loin', 'Pork loin', 'meat', 'g', { yieldFactor: 0.92 }),
  ing('beef-shin', 'Beef shin', 'meat', 'g', { yieldFactor: 0.85 }),
  ing('beef-bones', 'Beef marrow bones', 'meat', 'g'),
  ing('duck-leg', 'Duck leg', 'meat', 'ea', { unitWeightG: 280 }),
  ing('bacon', 'Smoked bacon', 'meat', 'g', { yieldFactor: 0.95 }),
  ing('trout', 'Trout, whole', 'fish', 'g', {
    yieldFactor: 0.52,
    allergens: reviewed('fish'),
  }),

  // --- Produce. Peeling and picking losses. ---
  ing('potato', 'Potatoes', 'produce', 'g', { yieldFactor: 0.78 }),
  ing('onion', 'Onion', 'produce', 'g', { yieldFactor: 0.88 }),
  ing('carrot', 'Carrot', 'produce', 'g', { yieldFactor: 0.82 }),
  ing('celeriac', 'Celeriac', 'produce', 'g', {
    yieldFactor: 0.75,
    allergens: reviewed('celery'),
  }),
  ing('garlic', 'Garlic', 'produce', 'g', { yieldFactor: 0.85 }),
  // Bought by the bunch, used by the gram, and barely half of it is usable.
  ing('parsley', 'Flat-leaf parsley', 'produce', 'g', {
    unitWeightG: 30,
    yieldFactor: 0.56,
  }),
  ing('spinach', 'Baby spinach', 'produce', 'g', { yieldFactor: 0.92 }),
  ing('mushroom', 'Chestnut mushrooms', 'produce', 'g', { yieldFactor: 0.95 }),
  ing('cabbage', 'Sauerkraut', 'produce', 'g'),
  ing('lemon', 'Lemon', 'produce', 'ea', { unitWeightG: 110 }),

  // --- Dairy. All milk, and the creams need densities. ---
  ing('butter', 'Butter', 'dairy', 'g', { allergens: reviewed('milk') }),
  ing('cream-33', 'Cream 33%', 'dairy', 'ml', {
    density: 1.01,
    allergens: reviewed('milk'),
  }),
  ing('milk', 'Milk 3.5%', 'dairy', 'ml', {
    density: 1.03,
    allergens: reviewed('milk'),
  }),
  ing('parmesan', 'Parmigiano Reggiano 24m', 'dairy', 'g', {
    allergens: reviewed('milk'),
  }),
  ing('bryndza', 'Bryndza, sheep', 'dairy', 'g', { allergens: reviewed('milk') }),
  ing('smotana', 'Sour cream 16%', 'dairy', 'g', { allergens: reviewed('milk') }),

  // --- Dry goods. The gluten block, and the nut. ---
  ing('flour-wheat', 'Wheat flour T650', 'dry', 'g', {
    allergens: reviewed(['gluten', 'wheat']),
  }),
  ing('breadcrumbs', 'Breadcrumbs', 'dry', 'g', {
    allergens: reviewed(['gluten', 'wheat']),
  }),
  ing('pasta-egg', 'Egg pasta, dry', 'dry', 'g', {
    allergens: reviewed(['gluten', 'wheat'], 'eggs'),
  }),
  ing('bread-rye', 'Rye bread', 'dry', 'g', {
    allergens: reviewed(['gluten', 'rye'], ['gluten', 'wheat']),
  }),
  ing('walnuts', 'Walnut halves', 'dry', 'g', {
    allergens: reviewedProfile(
      [
        { allergen: 'nuts', status: 'contains', source: 'walnut' },
        // The supplier packs walnuts on a line that also handles hazelnut.
        // That is a different claim from "contains", and it survives as one.
        { allergen: 'nuts', status: 'may_contain', source: 'hazelnut' },
      ],
      CHEF,
      SPEC,
      '2026-09-01T09:00:00.000Z',
    ),
  }),
  ing('poppy-seed', 'Poppy seed, ground', 'dry', 'g'),
  ing('sugar', 'Caster sugar', 'dry', 'g'),
  ing('salt', 'Salt', 'dry', 'g'),
  ing('pepper', 'Black pepper, ground', 'dry', 'g'),
  ing('egg', 'Eggs, size M', 'dry', 'ea', {
    unitWeightG: 58,
    allergens: reviewed('eggs'),
  }),

  // --- Liquids where mass and volume genuinely differ. ---
  ing('olive-oil', 'Olive oil, extra virgin', 'oils', 'ml', { density: 0.91 }),
  ing('sunflower-oil', 'Sunflower oil', 'oils', 'ml', { density: 0.92 }),
  ing('honey', 'Acacia honey', 'oils', 'g', { density: 1.42 }),
  ing('white-wine', 'White wine, dry', 'drinks', 'ml', {
    density: 0.99,
    allergens: reviewed('sulphites'),
  }),
  ing('red-wine', 'Red wine, dry', 'drinks', 'ml', {
    density: 0.99,
    allergens: reviewed('sulphites'),
  }),
  ing('tomato-tin', 'Chopped tomatoes, tinned', 'dry', 'g'),
  ing('mustard-dijon', 'Dijon mustard', 'dry', 'g', { allergens: reviewed('mustard') }),

  // --- Two ingredients nobody has checked. ---
  // These exist so the allergen declaration can be seen refusing. A stock cube
  // is exactly the sort of thing that carries celery and wheat without anyone
  // thinking of it as an allergen-bearing ingredient.
  ing('stock-cube', 'Vegetable stock cube', 'dry', 'g', { allergens: UNREVIEWED }),
  ing('dumpling-mix', 'Potato dumpling flour mix', 'dry', 'g', { allergens: UNREVIEWED }),
];

function dish(
  id: string,
  name: string,
  priceGross: number,
  components: Recipe['components'],
  vatRate?: number,
): Recipe {
  return {
    id,
    name,
    kind: 'dish',
    batchYield: { value: 1, unit: 'ea' },
    components,
    menuPriceGross: eur(priceGross),
    ...(vatRate !== undefined ? { vatRate } : {}),
    provenance: { kind: 'seed' },
    confirmedAt: '2026-09-01T09:00:00.000Z',
  };
}

function prep(
  id: string,
  name: string,
  batchYield: Recipe['batchYield'],
  components: Recipe['components'],
): Recipe {
  return {
    id,
    name,
    kind: 'prep',
    batchYield,
    components,
    provenance: { kind: 'seed' },
    confirmedAt: '2026-09-01T09:00:00.000Z',
  };
}

const g = (id: string, value: number, note?: string): Recipe['components'][number] => ({
  ref: { kind: 'ingredient', id },
  quantity: { value, unit: 'g' },
  ...(note ? { note } : {}),
});
const ml = (id: string, value: number, note?: string): Recipe['components'][number] => ({
  ref: { kind: 'ingredient', id },
  quantity: { value, unit: 'ml' },
  ...(note ? { note } : {}),
});
const ea = (id: string, value: number, note?: string): Recipe['components'][number] => ({
  ref: { kind: 'ingredient', id },
  quantity: { value, unit: 'ea' },
  ...(note ? { note } : {}),
});
const sub = (id: string, value: number, unit: BaseUnit): Recipe['components'][number] => ({
  ref: { kind: 'recipe', id },
  quantity: { value, unit },
});

export const RECIPES: Recipe[] = [
  // --- Preps. demi-glace is used by the ragu, which is used by a dish:
  // --- two levels of nesting, which is where rollups usually go wrong.
  prep('prep-demi', 'Demi-glace', { value: 2000, unit: 'ml' }, [
    g('beef-bones', 3000),
    g('carrot', 300, 'rough cut'),
    g('onion', 300),
    g('celeriac', 200),
    ml('red-wine', 500),
    g('tomato-tin', 200),
    g('salt', 15),
  ]),
  prep('prep-ragu', 'Beef ragù', { value: 2400, unit: 'g' }, [
    g('beef-shin', 1800, 'diced'),
    sub('prep-demi', 400, 'ml'),
    g('onion', 250),
    g('carrot', 200),
    g('celeriac', 150),
    g('tomato-tin', 700),
    ml('red-wine', 300),
    ml('olive-oil', 40),
    g('salt', 12),
    g('pepper', 3),
  ]),
  prep('prep-bryndza', 'Bryndza sauce', { value: 1200, unit: 'g' }, [
    g('bryndza', 700),
    g('smotana', 350),
    ml('milk', 150),
    g('pepper', 2),
  ]),
  prep('prep-garlic-butter', 'Garlic butter', { value: 520, unit: 'g' }, [
    g('butter', 500),
    g('garlic', 40),
    g('parsley', 15, 'picked'),
    g('salt', 4),
  ]),

  // --- Dishes ---
  dish('dish-schnitzel', 'Vyprážaný bravčový rezeň', 11.9, [
    g('pork-loin', 180, 'trimmed, beaten'),
    g('flour-wheat', 25),
    ea('egg', 1),
    g('breadcrumbs', 60),
    ml('sunflower-oil', 40, 'absorbed in frying'),
    ea('lemon', 0.25),
    g('salt', 3),
    g('potato', 220, 'peeled, boiled'),
  ]),
  dish('dish-halusky', 'Bryndzové halušky so slaninou', 9.9, [
    g('potato', 350, 'peeled, grated'),
    g('dumpling-mix', 90),
    sub('prep-bryndza', 140, 'g'),
    g('bacon', 35),
    g('salt', 4),
  ]),
  dish('dish-chicken', 'Kurací steak s demi-glace', 12.9, [
    g('chicken-thigh', 200, 'deboned'),
    sub('prep-demi', 70, 'ml'),
    sub('prep-garlic-butter', 20, 'g'),
    g('parsley', 5, 'picked'),
    g('potato', 200),
    g('salt', 3),
    g('pepper', 1),
  ]),
  dish('dish-ragu-pasta', 'Hovädzie ragù s cestovinami', 13.9, [
    sub('prep-ragu', 220, 'g'),
    g('pasta-egg', 120),
    g('parmesan', 20),
    g('parsley', 4, 'picked'),
    ml('olive-oil', 8),
  ]),
  dish('dish-trout', 'Pstruh na masle', 16.5, [
    g('trout', 320, 'filleted'),
    g('butter', 25),
    ea('lemon', 0.3),
    g('parsley', 6, 'picked'),
    g('potato', 200),
    g('salt', 3),
  ]),
  dish('dish-duck', 'Kačacie stehno s kapustou', 17.9, [
    ea('duck-leg', 1),
    g('cabbage', 200),
    sub('prep-demi', 60, 'ml'),
    g('onion', 60),
    g('salt', 3),
  ]),
  dish('dish-soup', 'Cesnaková polievka', 4.5, [
    g('garlic', 12),
    sub('prep-demi', 280, 'ml'),
    g('bread-rye', 40, 'croutons'),
    g('stock-cube', 4),
    g('salt', 2),
  ]),
  dish('dish-salad', 'Špenátový šalát s orechmi', 8.9, [
    g('spinach', 90),
    g('walnuts', 25),
    ml('olive-oil', 15),
    g('honey', 8),
    g('mustard-dijon', 4),
    g('salt', 1),
  ]),
  dish('dish-mushroom', 'Hríbová omáčka s knedľou', 10.9, [
    g('mushroom', 150),
    ml('cream-33', 80),
    g('flour-wheat', 20),
    g('onion', 50),
    g('dumpling-mix', 110),
    g('parsley', 4, 'picked'),
    g('salt', 3),
  ]),
  dish('dish-makovnik', 'Makovník', 4.9, [
    g('flour-wheat', 60),
    g('poppy-seed', 70),
    g('butter', 30),
    ea('egg', 1),
    g('sugar', 45),
    ml('milk', 50),
  ]),
];
