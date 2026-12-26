import { DENSITY_SCALE, formatClass, type DensityBand } from './freight.ts';

export interface ClassProfile {
  freightClass: number;
  /** URL segment: 92.5 becomes "92-5". */
  slug: string;
  band: DensityBand;
  /** One-line summary used as the meta description seed. */
  summary: string;
  commodities: string[];
  /** The thing a shipper at this class most needs to know. */
  note: string;
}

const DETAIL: Record<number, Omit<ClassProfile, 'freightClass' | 'slug' | 'band'>> = {
  50: {
    summary:
      'The cheapest class there is: freight at 50 pounds per cubic foot or more, dense enough to fill a trailer by weight long before it fills it by volume.',
    commodities: ['Bar stock and billet', 'Ingots', 'Sand, gravel and aggregate', 'Bricks on pallets', 'Dense metal castings'],
    note:
      'Class 50 did not exist as a density outcome before 19 July 2025 — the old scale stopped at "30 pcf or greater equals class 60". If you ship genuinely dense material and are still being rated class 60, that is worth a conversation with your carrier, because the current scale would put you two bands cheaper.',
  },
  55: {
    summary:
      'Freight between 35 and 50 pounds per cubic foot, one of the two bands created when the 2025 docket split the old class 60 ceiling.',
    commodities: ['Stone and slab', 'Dense construction materials', 'Hardwood flooring', 'Packaged cement products'],
    note:
      'Like class 50, this band is new in 2025. Dense building materials that used to bottom out at class 60 now have somewhere cheaper to go. Check old rate agreements: they may still reference the pre-2025 band.',
  },
  60: {
    summary:
      'Freight between 30 and 35 pounds per cubic foot. Under the old scale this was the floor; now it is the top of three dense bands.',
    commodities: ['Steel sheet and plate', 'Ceramic tile', 'Cement board', 'Boxed car parts', 'Dense machined components'],
    note:
      'Because class 60 used to catch everything above 30 pcf, a lot of freight sits here out of habit rather than measurement. If your density is comfortably over 35, you are in class 55 or 50 and should be billed accordingly.',
  },
  65: {
    summary:
      'Freight between 22.5 and 30 pounds per cubic foot — dense consumer goods and liquids in cases.',
    commodities: ['Bottled and canned drinks', 'Boxed tooling', 'Books in cases', 'Tinned goods', 'Auto accessories'],
    note:
      'This is a common landing place for palletised retail goods. Watch the upper edge: at 30 pcf you drop into class 60, and the difference between 29.8 and 30.1 pcf is a few pounds on a standard pallet.',
  },
  70: {
    summary:
      'Freight between 15 and 22.5 pounds per cubic foot. The widest band on the scale, and where a great deal of ordinary LTL freight sits.',
    commodities: ['Car and truck parts', 'Flooring and tiles', 'Tyres', 'Food in cases', 'Machinery parts'],
    note:
      'The band spans 7.5 pcf, so shipments here are unusually tolerant of a measuring discrepancy — good news if your dimensions are approximate. A shipment at exactly 15.0 pcf is class 70, not 85: bands include their lower bound.',
  },
  85: {
    summary:
      'Freight between 12 and 15 pounds per cubic foot — crated machinery and assembled equipment.',
    commodities: ['Crated machinery', 'Engines and transmissions', 'Cast iron stoves', 'Dense assembled equipment'],
    note:
      'Crating is what usually puts freight in this band rather than a denser one: the crate adds volume without adding much weight. If you are near the 15 pcf edge, a tighter crate can be worth a class.',
  },
  92.5: {
    summary:
      'Freight between 10 and 12 pounds per cubic foot. A narrow 2 pcf band, so shipments here sit close to an edge by definition.',
    commodities: ['Books and printed matter', 'Canned goods', 'Machined parts in cartons', 'Computer hardware'],
    note:
      'This is one of the two narrowest bands on the scale. Two inches of extra pallet height, or fifty pounds less than you declared, will move the class. Measure this one properly and round against yourself.',
  },
  100: {
    summary:
      'Freight between 8 and 10 pounds per cubic foot — the single most common class in LTL, and the default a lot of shippers guess at.',
    commodities: ['Boxed hardware', 'Cabinets and casegoods', 'Wine and spirits in cases', 'Caster wheels', 'Boxed housewares'],
    note:
      'A standard 48 × 40 × 48 inch pallet at 430 to 530 lb lands here, which is why class 100 is the commonest guess and often the correct one. It is still a guess: at 533 lb on that footprint you are class 92.5 and paying more than you need to.',
  },
  125: {
    summary:
      'Freight between 6 and 8 pounds per cubic foot — small appliances and boxed goods with a lot of protective packaging.',
    commodities: ['Small appliances', 'Boxed housewares', 'Light fixtures', 'Packaged electronics', 'Vacuum cleaners'],
    note:
      'Packaging is usually what lands freight here. Where product is protected by a lot of void fill, reducing carton size is the cheapest route to a lower class — the weight is not going to change.',
  },
  175: {
    summary:
      'Freight between 4 and 6 pounds per cubic foot — bulky goods where the shipment is mostly shape.',
    commodities: ['Clothing on racks', 'Upholstered seating', 'Large appliances', 'Boxed bicycles', 'Metal cabinets'],
    note:
      'By this point you are paying mostly for deck space. Consolidating two part-filled pallets into one full one often moves the shipment two bands down and saves more than the extra handling costs.',
  },
  250: {
    summary:
      'Freight between 2 and 4 pounds per cubic foot — mattresses, plastics and anything substantially made of air.',
    commodities: ['Mattresses and bedding', 'Bagged insulation', 'Bulky plastic mouldings', 'Plasma screens', 'Assembled displays'],
    note:
      'High classes are where consolidation pays most dramatically. Check our calculator for the weight needed to reach the next band down: on a standard pallet the jump from 250 to 175 needs only about 110 extra pounds.',
  },
  300: {
    summary:
      'Freight between 1 and 2 pounds per cubic foot — assembled furniture and large hollow goods.',
    commodities: ['Assembled furniture', 'Kayaks and canoes', 'Light fixtures', 'Wood cabinets, assembled', 'Large moulded goods'],
    note:
      'Shipping assembled goods is expensive by design. Where a product can ship knocked down and be assembled at destination, the class difference between 300 and 125 usually dwarfs the assembly labour.',
  },
  400: {
    summary:
      'Freight under 1 pound per cubic foot — the most expensive class on the scale, for shipments that are almost entirely volume.',
    commodities: ['Lampshades', 'Inflated goods', 'Empty crates and drums', 'Foam packing', 'Ping pong balls in cases'],
    note:
      'At under 1 pcf you are buying trailer space and nothing else. If freight routinely classes at 400, the question worth asking is whether it should move LTL at all, or whether a volume or partial-truckload rate for a full consolidated load works out cheaper per unit.',
  },
};

export const CLASS_PROFILES: ClassProfile[] = [...DENSITY_SCALE]
  .reverse()
  .map((band) => {
    const detail = DETAIL[band.freightClass];
    if (!detail) throw new Error(`No written profile for class ${band.freightClass}`);
    return {
      freightClass: band.freightClass,
      slug: formatClass(band.freightClass).replace('.', '-'),
      band,
      ...detail,
    };
  });

export const profileFor = (slug: string): ClassProfile | undefined =>
  CLASS_PROFILES.find((p) => p.slug === slug);

/** Standard 48 x 40 x 48 inch pallet, used to express bands as weights. */
export const PALLET_CF = (48 * 40 * 48) / 1728;

export function weightRangeOnPallet(band: DensityBand): { low: number; high: number | null } {
  return {
    low: Math.round(band.minInclusive * PALLET_CF),
    high: band.maxExclusive === null ? null : Math.round(band.maxExclusive * PALLET_CF),
  };
}
