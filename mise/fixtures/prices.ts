/**
 * Price trajectories for the demo.
 *
 * Each ingredient gets a starting wholesale price, a pack as the supplier
 * writes it, and a shape over the sixteen weeks of history. The shapes are
 * chosen to test the alerting, not to decorate it:
 *
 *   creep  -- the signal. A protein drifting up a little every few weeks is
 *             invisible on a P&L and is what the price watch exists to catch.
 *   spike  -- a sharp move that stays, like the butter market in 2024-25.
 *   bounce -- seasonal noise around a stable mean. This MUST NOT raise an
 *             alert; it is what breaks naive first-price-versus-last-price
 *             comparisons, and why the baseline here is a median.
 *   fall   -- so the report is not only ever bad news.
 */

export type Shape =
  | { kind: 'flat' }
  | { kind: 'creep'; totalRise: number }
  | { kind: 'spike'; atWeek: number; rise: number }
  | { kind: 'bounce'; amplitude: number; periodWeeks: number }
  | { kind: 'fall'; totalFall: number };

export interface ProductSpec {
  readonly productId: string;
  readonly supplierId: string;
  readonly ingredientId: string;
  /** As the supplier prints it on the invoice. */
  readonly description: string;
  readonly packSpec: string;
  /** Net price of one pack, in euros, at week 0. */
  readonly startPackPrice: number;
  readonly shape: Shape;
  /** Deliver every N weeks. */
  readonly everyWeeks: number;
  readonly code?: string;
}

export const PRODUCTS: ProductSpec[] = [
  // --- The headline: chicken creeping up 18% over four months. ---
  {
    productId: 'p-maso-chicken', supplierId: 'sup-maso', ingredientId: 'chicken-thigh',
    description: 'KURACIE STEHNÁ S KOSŤOU CHLAD.', packSpec: '5 kg', code: 'MZ-114',
    startPackPrice: 21.0, shape: { kind: 'creep', totalRise: 0.18 }, everyWeeks: 1,
  },
  {
    productId: 'p-maso-pork', supplierId: 'sup-maso', ingredientId: 'pork-loin',
    description: 'BRAVČOVÁ KARÉ B.K.', packSpec: '1 x 2,5 kg', code: 'MZ-207',
    startPackPrice: 17.0, shape: { kind: 'creep', totalRise: 0.06 }, everyWeeks: 1,
  },
  {
    productId: 'p-maso-beefshin', supplierId: 'sup-maso', ingredientId: 'beef-shin',
    description: 'HOVÄDZIA KLIŽKA', packSpec: '5kg', code: 'MZ-330',
    startPackPrice: 47.5, shape: { kind: 'creep', totalRise: 0.09 }, everyWeeks: 2,
  },
  {
    productId: 'p-maso-bones', supplierId: 'sup-maso', ingredientId: 'beef-bones',
    description: 'HOVÄDZIE KOSTI ŠPIKOVÉ', packSpec: '10 kg', code: 'MZ-901',
    startPackPrice: 22.0, shape: { kind: 'flat' }, everyWeeks: 3,
  },
  {
    productId: 'p-maso-duck', supplierId: 'sup-maso', ingredientId: 'duck-leg',
    description: 'KAČACIE STEHNO', packSpec: '12 ks', code: 'MZ-455',
    startPackPrice: 37.2, shape: { kind: 'creep', totalRise: 0.07 }, everyWeeks: 2,
  },
  {
    productId: 'p-maso-bacon', supplierId: 'sup-maso', ingredientId: 'bacon',
    description: 'SLANINA ÚDENÁ', packSpec: '2,5 kg', code: 'MZ-512',
    startPackPrice: 22.25, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-bid-trout', supplierId: 'sup-bidfood', ingredientId: 'trout',
    description: 'PSTRUH DÚHOVÝ CELÝ CHLAD', packSpec: '4 kg', code: 'BF-7781',
    startPackPrice: 39.2, shape: { kind: 'flat' }, everyWeeks: 2,
  },

  // --- Butter: a sharp rise that does not come back down. ---
  {
    productId: 'p-bid-butter', supplierId: 'sup-bidfood', ingredientId: 'butter',
    description: 'MASLO 82% 250G', packSpec: '10 x 250 g', code: 'BF-2201',
    startPackPrice: 22.25, shape: { kind: 'spike', atWeek: 8, rise: 0.31 }, everyWeeks: 1,
  },

  // --- Potatoes: seasonal bounce. No alert should come out of this. ---
  {
    productId: 'p-zel-potato', supplierId: 'sup-zelovoc', ingredientId: 'potato',
    description: 'ZEMIAKY KONZUMNÉ A', packSpec: '25 kg',
    startPackPrice: 21.25, shape: { kind: 'bounce', amplitude: 0.17, periodWeeks: 6 }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-onion', supplierId: 'sup-zelovoc', ingredientId: 'onion',
    description: 'CIBUĽA ŽLTÁ', packSpec: '10 kg',
    startPackPrice: 9.5, shape: { kind: 'bounce', amplitude: 0.1, periodWeeks: 5 }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-carrot', supplierId: 'sup-zelovoc', ingredientId: 'carrot',
    description: 'MRKVA PRANÁ', packSpec: '10 kg',
    startPackPrice: 11.0, shape: { kind: 'flat' }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-celeriac', supplierId: 'sup-zelovoc', ingredientId: 'celeriac',
    description: 'ZELER BUĽVOVÝ', packSpec: '5 kg',
    startPackPrice: 8.0, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-zel-garlic', supplierId: 'sup-zelovoc', ingredientId: 'garlic',
    description: 'CESNAK BIELY', packSpec: '1 kg',
    startPackPrice: 6.5, shape: { kind: 'creep', totalRise: 0.22 }, everyWeeks: 1,
  },
  // Bought by the bunch, used by the gram. The price book will hold a price
  // per unit while every recipe asks for grams.
  {
    productId: 'p-zel-parsley', supplierId: 'sup-zelovoc', ingredientId: 'parsley',
    description: 'PETRŽLEN VŇAŤ', packSpec: '1 bunch',
    startPackPrice: 0.55, shape: { kind: 'creep', totalRise: 0.3 }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-spinach', supplierId: 'sup-zelovoc', ingredientId: 'spinach',
    description: 'ŠPENÁT BABY', packSpec: '6 x 500 g',
    startPackPrice: 21.6, shape: { kind: 'flat' }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-mushroom', supplierId: 'sup-zelovoc', ingredientId: 'mushroom',
    description: 'ŠAMPIŇÓNY HNEDÉ', packSpec: '2,5 kg',
    startPackPrice: 10.25, shape: { kind: 'bounce', amplitude: 0.12, periodWeeks: 4 }, everyWeeks: 1,
  },
  {
    productId: 'p-zel-cabbage', supplierId: 'sup-zelovoc', ingredientId: 'cabbage',
    description: 'KAPUSTA KYSLÁ', packSpec: '5 kg',
    startPackPrice: 9.75, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-zel-lemon', supplierId: 'sup-zelovoc', ingredientId: 'lemon',
    description: 'CITRÓN', packSpec: '30 ks',
    startPackPrice: 12.6, shape: { kind: 'flat' }, everyWeeks: 1,
  },

  // --- Dairy ---
  {
    productId: 'p-bid-cream', supplierId: 'sup-bidfood', ingredientId: 'cream-33',
    description: 'SMOTANA NA ŠĽAHANIE 33%', packSpec: '12 x 1 l', code: 'BF-2310',
    startPackPrice: 40.8, shape: { kind: 'creep', totalRise: 0.08 }, everyWeeks: 1,
  },
  {
    productId: 'p-bid-milk', supplierId: 'sup-bidfood', ingredientId: 'milk',
    description: 'MLIEKO PLNOTUČNÉ 3,5%', packSpec: '12 x 1 l', code: 'BF-2301',
    startPackPrice: 12.6, shape: { kind: 'flat' }, everyWeeks: 1,
  },
  // Parmesan from two suppliers: the spread case.
  {
    productId: 'p-bid-parmesan', supplierId: 'sup-bidfood', ingredientId: 'parmesan',
    description: 'PARMIGIANO REGGIANO 24M', packSpec: '1 kg', code: 'BF-5512',
    startPackPrice: 24.5, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-metro-parmesan', supplierId: 'sup-metro', ingredientId: 'parmesan',
    description: 'PARMIGIANO REGGIANO DOP 24 MES.', packSpec: '2 x 1 kg', code: 'MT-88120',
    startPackPrice: 42.4, shape: { kind: 'flat' }, everyWeeks: 3,
  },
  {
    productId: 'p-bid-bryndza', supplierId: 'sup-bidfood', ingredientId: 'bryndza',
    description: 'BRYNDZA OVČIA', packSpec: '5 kg', code: 'BF-2440',
    startPackPrice: 49.0, shape: { kind: 'creep', totalRise: 0.11 }, everyWeeks: 1,
  },
  {
    productId: 'p-bid-smotana', supplierId: 'sup-bidfood', ingredientId: 'smotana',
    description: 'KYSLÁ SMOTANA 16%', packSpec: '6 x 900 g', code: 'BF-2320',
    startPackPrice: 14.04, shape: { kind: 'flat' }, everyWeeks: 1,
  },

  // --- Dry goods ---
  {
    productId: 'p-metro-flour', supplierId: 'sup-metro', ingredientId: 'flour-wheat',
    description: 'MÚKA HLADKÁ T650', packSpec: '10 kg', code: 'MT-10021',
    startPackPrice: 7.2, shape: { kind: 'flat' }, everyWeeks: 3,
  },
  {
    productId: 'p-metro-breadcrumbs', supplierId: 'sup-metro', ingredientId: 'breadcrumbs',
    description: 'STRÚHANKA', packSpec: '5 kg', code: 'MT-10044',
    startPackPrice: 8.0, shape: { kind: 'flat' }, everyWeeks: 3,
  },
  {
    productId: 'p-metro-pasta', supplierId: 'sup-metro', ingredientId: 'pasta-egg',
    description: 'CESTOVINY VAJEČNÉ ŠIROKÉ REZANCE', packSpec: '6 x 500 g', code: 'MT-10190',
    startPackPrice: 7.2, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-pek-bread', supplierId: 'sup-pekaren', ingredientId: 'bread-rye',
    description: 'CHLIEB RAŽNÝ 500G', packSpec: '20 x 500 g',
    startPackPrice: 28.0, shape: { kind: 'creep', totalRise: 0.05 }, everyWeeks: 1,
  },
  {
    productId: 'p-metro-walnuts', supplierId: 'sup-metro', ingredientId: 'walnuts',
    description: 'VLAŠSKÉ ORECHY POLOVICE', packSpec: '2,5 kg', code: 'MT-20330',
    startPackPrice: 33.75, shape: { kind: 'fall', totalFall: 0.09 }, everyWeeks: 4,
  },
  {
    productId: 'p-metro-poppy', supplierId: 'sup-metro', ingredientId: 'poppy-seed',
    description: 'MAK MLETÝ', packSpec: '1 kg', code: 'MT-20110',
    startPackPrice: 7.9, shape: { kind: 'flat' }, everyWeeks: 4,
  },
  {
    productId: 'p-metro-sugar', supplierId: 'sup-metro', ingredientId: 'sugar',
    description: 'CUKOR KRYŠTÁLOVÝ', packSpec: '10 kg', code: 'MT-10002',
    startPackPrice: 9.5, shape: { kind: 'flat' }, everyWeeks: 4,
  },
  {
    productId: 'p-metro-salt', supplierId: 'sup-metro', ingredientId: 'salt',
    description: 'SOĽ JEDLÁ', packSpec: '25 kg', code: 'MT-10001',
    startPackPrice: 9.5, shape: { kind: 'flat' }, everyWeeks: 8,
  },
  {
    productId: 'p-metro-pepper', supplierId: 'sup-metro', ingredientId: 'pepper',
    description: 'KORENIE ČIERNE MLETÉ', packSpec: '1 kg', code: 'MT-20501',
    startPackPrice: 14.0, shape: { kind: 'creep', totalRise: 0.14 }, everyWeeks: 6,
  },
  {
    productId: 'p-metro-egg', supplierId: 'sup-metro', ingredientId: 'egg',
    description: 'VAJCIA SLEPAČIE M', packSpec: '30 ks', code: 'MT-30010',
    startPackPrice: 6.3, shape: { kind: 'creep', totalRise: 0.12 }, everyWeeks: 1,
  },
  {
    productId: 'p-metro-tomato', supplierId: 'sup-metro', ingredientId: 'tomato-tin',
    description: 'PARADAJKY KRÁJANÉ V ŠŤAVE', packSpec: '6 x 2,5 kg', code: 'MT-10310',
    startPackPrice: 20.25, shape: { kind: 'flat' }, everyWeeks: 3,
  },
  {
    productId: 'p-metro-mustard', supplierId: 'sup-metro', ingredientId: 'mustard-dijon',
    description: 'HORČICA DIJON', packSpec: '6 x 500 g', code: 'MT-10402',
    startPackPrice: 13.8, shape: { kind: 'flat' }, everyWeeks: 6,
  },
  {
    productId: 'p-metro-stockcube', supplierId: 'sup-metro', ingredientId: 'stock-cube',
    description: 'BUJÓN ZELENINOVÝ', packSpec: '1 kg', code: 'MT-10420',
    startPackPrice: 9.8, shape: { kind: 'flat' }, everyWeeks: 4,
  },
  {
    productId: 'p-metro-dumpling', supplierId: 'sup-metro', ingredientId: 'dumpling-mix',
    description: 'ZMES NA ZEMIAKOVÉ CESTO', packSpec: '10 kg', code: 'MT-10033',
    startPackPrice: 14.5, shape: { kind: 'flat' }, everyWeeks: 2,
  },

  // --- Oils and wine ---
  {
    productId: 'p-metro-olive', supplierId: 'sup-metro', ingredientId: 'olive-oil',
    description: 'OLIVOVÝ OLEJ EXTRA VIRGIN', packSpec: '6 x 1 l', code: 'MT-10210',
    startPackPrice: 44.4, shape: { kind: 'fall', totalFall: 0.12 }, everyWeeks: 3,
  },
  {
    productId: 'p-metro-sunflower', supplierId: 'sup-metro', ingredientId: 'sunflower-oil',
    description: 'OLEJ SLNEČNICOVÝ', packSpec: '10 l', code: 'MT-10200',
    startPackPrice: 18.5, shape: { kind: 'flat' }, everyWeeks: 2,
  },
  {
    productId: 'p-metro-honey', supplierId: 'sup-metro', ingredientId: 'honey',
    description: 'MED AGÁTOVÝ', packSpec: '1 kg', code: 'MT-10610',
    startPackPrice: 9.5, shape: { kind: 'flat' }, everyWeeks: 6,
  },
  {
    productId: 'p-bid-whitewine', supplierId: 'sup-bidfood', ingredientId: 'white-wine',
    description: 'VÍNO BIELE SUCHÉ 0,75L', packSpec: '6 x 0,75 l', code: 'BF-9010',
    startPackPrice: 17.1, shape: { kind: 'flat' }, everyWeeks: 4,
  },
  {
    productId: 'p-bid-redwine', supplierId: 'sup-bidfood', ingredientId: 'red-wine',
    description: 'VÍNO ČERVENÉ SUCHÉ 0,75L', packSpec: '6 x 0,75 l', code: 'BF-9020',
    startPackPrice: 18.9, shape: { kind: 'flat' }, everyWeeks: 3,
  },
];

/**
 * Products that cannot become a price, on purpose.
 *
 * Every real invoice feed has these, and a system that hides them produces a
 * food cost that is quietly missing a supplier. They land in a queue with the
 * specific question each one needs answered.
 */
export const PROBLEM_PRODUCTS = [
  {
    productId: 'p-metro-oil-case', supplierId: 'sup-metro', ingredientId: 'sunflower-oil',
    description: 'OLEJ SLNEČNICOVÝ KARTÓN', packSpec: 'karton', code: 'MT-10200C',
    packPrice: 74.0,
  },
  {
    productId: 'p-bid-unknown', supplierId: 'sup-bidfood',
    description: 'OMÁČKA DEMI GLACE KONCENTRÁT 1KG', packSpec: '1 kg', code: 'BF-3390',
    packPrice: 18.4,
  },
  {
    productId: 'p-maso-bare', supplierId: 'sup-maso', ingredientId: 'bacon',
    description: 'SLANINA ÚDENÁ VÁHA', packSpec: '5', code: 'MZ-512V',
    packPrice: 44.5,
  },
] as const;

export function priceAtWeek(spec: ProductSpec, week: number, weeks: number): number {
  const t = weeks <= 1 ? 0 : week / (weeks - 1);
  const base = spec.startPackPrice;
  switch (spec.shape.kind) {
    case 'flat':
      return base;
    case 'creep':
      return base * (1 + spec.shape.totalRise * t);
    case 'fall':
      return base * (1 - spec.shape.totalFall * t);
    case 'spike':
      return week < spec.shape.atWeek ? base : base * (1 + spec.shape.rise);
    case 'bounce':
      return base * (1 + spec.shape.amplitude * Math.sin((2 * Math.PI * week) / spec.shape.periodWeeks));
  }
}
