/**
 * Commodity-level guidance: what a given kind of freight typically weighs per
 * cubic foot, and therefore what it usually classes at.
 *
 * The classes here are never written by hand. Each commodity states a density
 * range and the classes are derived from it through bandForDensity, the same
 * function the calculators and the tests use. A typo in a density moves the
 * class with it; a class cannot silently contradict the scale.
 *
 * These are typical packed densities, observed ranges rather than rules. Many
 * commodities still carry their own fixed classification in the NMFC, and no
 * density figure overrides that. Every page built from this says so.
 */

import { bandForDensity } from './freight.ts';

export interface Commodity {
  slug: string;
  /** Used in headings: "Freight class for <name>". */
  name: string;
  /** Sentence case, used in prose mid-sentence. */
  noun: string;
  /** Typical packed density range in lb per cubic foot, low first. */
  densityLow: number;
  densityHigh: number;
  summary: string;
  /** Why the range is as wide as it is. */
  variance: string;
  /** Concrete, checkable levers for a lower class. */
  levers: string[];
  /** The mistake that most often gets this commodity reclassified. */
  pitfall: string;
  /** Does this commodity commonly carry a fixed NMFC class? */
  oftenFixed?: boolean;
}

export const COMMODITIES: readonly Commodity[] = [
  {
    slug: 'furniture',
    name: 'furniture',
    noun: 'furniture',
    densityLow: 2,
    densityHigh: 12,
    summary:
      'Assembled furniture is mostly air and classes high. The same furniture knocked down and flat-packed can be three or four bands cheaper.',
    variance:
      'An assembled sofa at roughly 90 by 40 by 36 inches takes up about 75 cubic feet and may weigh 150 pounds, which is around 2 pcf. Flat-packed, the identical goods can reach 10 to 12 pcf because the voids are gone.',
    levers: [
      'Ship knocked down wherever the product allows it. This is the single biggest lever in the whole category.',
      'Remove legs and feet, which add height and therefore volume without adding weight.',
      'Nest and interleave rather than crating each piece separately.',
      'Fill the pallet to a uniform height instead of leaving a tall item setting the height for everything.',
    ],
    pitfall:
      'Measuring the furniture rather than the shipping unit. Blanket wrap, corner protection and a pallet add several inches in every direction, and the carrier measures the outside of what arrives.',
  },
  {
    slug: 'mattresses',
    name: 'mattresses',
    noun: 'mattresses',
    densityLow: 1,
    densityHigh: 4,
    summary:
      'Among the lowest density freight that ships regularly, which puts uncompressed mattresses at the top of the scale.',
    variance:
      'A queen mattress is about 60 by 80 by 12 inches, roughly 33 cubic feet, and often around 80 pounds: close to 2.4 pcf. Roll-packed and boxed, the same mattress can exceed 10 pcf and classes far lower.',
    levers: [
      'Roll-pack and box if the construction permits it. The density change is dramatic.',
      'Ship flat-stacked in quantity rather than as single units, so the pallet is used fully.',
      'Keep foundations and frames on separate, denser handling units rather than averaging them in.',
    ],
    pitfall:
      'Assuming a stack of mattresses is denser than one. It is not: stacking adds weight and volume in the same proportion, so the density barely moves.',
  },
  {
    slug: 'machinery',
    name: 'machinery and machine parts',
    noun: 'machinery',
    densityLow: 12,
    densityHigh: 60,
    summary:
      'Dense, often very dense, so machinery usually sits at the cheap end of the scale. The complication is rarely class; it is handling.',
    variance:
      'A crated machine tool can exceed 50 pcf, while a machine with a large guarded frame or an enclosure may fall under 15 pcf despite being heavy.',
    levers: [
      'Crate tightly to the machine rather than building a generous box around it.',
      'Drain fluids and ship them separately where that is allowed; it reduces both weight and risk.',
      'Keep the crate under the tariff linear foot threshold if you can, since a long crate can lose class rating altogether.',
    ],
    pitfall:
      'Forgetting the crate and skid in the dimensions. On heavy freight the crate can add six inches in every direction, and that volume is yours.',
    oftenFixed: true,
  },
  {
    slug: 'auto-parts',
    name: 'auto parts',
    noun: 'auto parts',
    densityLow: 2,
    densityHigh: 45,
    summary:
      'The widest spread of any common category. Brake and driveline parts are dense and cheap to ship; body panels and bumpers are bulky and expensive.',
    variance:
      'A pallet of rotors or castings can pass 40 pcf and rate at the bottom of the scale. A pallet of bumper covers is mostly shaped air and can fall under 3 pcf, four or five bands higher.',
    levers: [
      'Never mix dense and bulky parts on one handling unit. The average penalises the dense half.',
      'Nest body panels and bumpers; they are designed to stack into each other.',
      'Consolidate small dense parts onto fewer, fuller pallets.',
    ],
    pitfall:
      'Classifying a mixed pallet by its heaviest contents. Density is computed on the whole handling unit, and the carrier measures that unit, not your line items.',
  },
  {
    slug: 'electronics',
    name: 'electronics',
    noun: 'electronics',
    densityLow: 3,
    densityHigh: 15,
    summary:
      'High value, but value no longer drives the class. Packaging does, and consumer electronics are packed for protection rather than for density.',
    variance:
      'A boxed television is largely void: a 65-inch set may be under 4 pcf. A pallet of boxed components, drives or small devices can reach 12 to 15 pcf.',
    levers: [
      'Palletise rather than shipping loose cartons, which both protects the goods and fills the cube.',
      'Build to a consistent height so the tallest carton is not setting the volume for the pallet.',
      'Ask whether protective packaging can be reduced once the goods are palletised and wrapped.',
    ],
    pitfall:
      'Assuming high declared value raises the class. Under the density-based system it does not — but it does raise your exposure if the freight is damaged, so insure accordingly.',
  },
  {
    slug: 'appliances',
    name: 'appliances',
    noun: 'appliances',
    densityLow: 4,
    densityHigh: 14,
    summary:
      'Large appliances are hollow by design, which keeps their density modest even though the units are heavy.',
    variance:
      'A refrigerator is a large insulated box with air inside and typically runs 5 to 7 pcf. A washing machine, with a motor and a concrete counterweight in a smaller cabinet, can reach 12 to 14.',
    levers: [
      'Ship on a pallet with the carton squared to the deck; overhang is pure wasted volume.',
      'Group heavy compact units with other heavy compact units rather than with hollow ones.',
      'Keep accessory boxes with the unit rather than as separate light handling units.',
    ],
    pitfall:
      'Treating the appliance carton as the shipping dimensions. Appliances usually ship on a skid, and the skid adds height.',
  },
  {
    slug: 'apparel',
    name: 'apparel and textiles',
    noun: 'apparel',
    densityLow: 5,
    densityHigh: 18,
    summary:
      'Boxed and compressed apparel is reasonably dense. Hanging garments are not, and the difference is several bands.',
    variance:
      'Folded apparel in cartons on a pallet commonly runs 10 to 15 pcf. The same garments on hanging rails occupy far more cube for the same weight and can fall below 6.',
    levers: [
      'Ship folded and boxed rather than hanging, whenever the goods tolerate it.',
      'Compress and fill cartons fully; part-filled cartons are a direct density loss.',
      'Stack to a full pallet height rather than shipping half-height pallets.',
    ],
    pitfall:
      'Shipping half-empty cartons to protect the goods. Air in the carton is air you pay to move, and it is usually cheaper to pack tighter and pack better.',
  },
  {
    slug: 'building-materials',
    name: 'building materials',
    noun: 'building materials',
    densityLow: 15,
    densityHigh: 70,
    summary:
      'Among the densest freight that moves by LTL, so building materials normally rate at or near the bottom of the scale.',
    variance:
      'Tile, stone, concrete products and banded lumber can pass 50 pcf. Insulation, by contrast, is one of the least dense commodities there is and belongs in a different conversation entirely.',
    levers: [
      'Band and unitise so the load measures as one tight unit.',
      'Watch the weight limit rather than the cube; dense freight hits payload first.',
      'Check the linear foot rule for long material, which frequently crosses it.',
    ],
    pitfall:
      'Overhang. Long material that extends past the pallet is measured at its true length, and it may also trigger an extreme length charge.',
  },
  {
    slug: 'tires',
    name: 'tires',
    noun: 'tires',
    densityLow: 6,
    densityHigh: 16,
    summary:
      'Tires are heavy for their size but hollow, and how they are stacked moves the density more than the tires themselves do.',
    variance:
      'Loose passenger tires laid flat trap a great deal of air and can fall near 7 pcf. The same tires racked, bundled or interlaced can approach 15.',
    levers: [
      'Interlace or bundle rather than stacking flat and loose.',
      'Band tires into tight columns so the unit measures as a solid block.',
      'Use a tire rack where volume allows, which also reduces damage and handling disputes.',
    ],
    pitfall:
      'Measuring to the top of a loosely stacked column that will settle or lean. The carrier measures what they find on the dock, which may be taller than what you built.',
  },
  {
    slug: 'paper-products',
    name: 'paper and printed matter',
    noun: 'paper',
    densityLow: 20,
    densityHigh: 50,
    summary:
      'Paper is deceptively heavy. Printed matter on skids is one of the denser things that moves by LTL and classes accordingly.',
    variance:
      'Cartons of books or printed material on a full pallet commonly run 30 to 45 pcf. Loosely packed or part-filled cartons can halve that.',
    levers: [
      'Fill cartons completely; paper rewards tight packing more than almost anything else.',
      'Use smaller cartons and more of them rather than large part-filled ones.',
      'Build the pallet to a full, square height.',
    ],
    pitfall:
      'Exceeding the pallet weight limit while the pallet still looks half built. Dense freight reaches a safe handling weight long before it looks full.',
  },
  {
    slug: 'plastic-products',
    name: 'plastic products',
    noun: 'plastic goods',
    densityLow: 1,
    densityHigh: 20,
    summary:
      'Almost the whole scale lives here. Resin and solid mouldings are dense; empty containers and formed packaging are among the lightest freight there is.',
    variance:
      'A pallet of resin in bags can exceed 35 pcf. A pallet of empty bottles or formed trays may not reach 2, because you are shipping the shape of the air inside.',
    levers: [
      'Nest formed and hollow goods; most are designed to nest and shippers often fail to.',
      'Ship preforms rather than blown containers where the receiving end can blow them.',
      'Separate resin from formed goods so the dense material is not averaged away.',
    ],
    pitfall:
      'Shipping empty containers unnested. It is the clearest example in freight of paying to move air, and it is usually avoidable.',
  },
  {
    slug: 'food-products',
    name: 'packaged food',
    noun: 'packaged food',
    densityLow: 10,
    densityHigh: 45,
    summary:
      'Canned and bottled goods are dense and rate cheaply. Snack and cereal style packaging is the opposite, and the two should never share a pallet.',
    variance:
      'A pallet of canned goods commonly runs 30 to 40 pcf. A pallet of bagged snacks, packed with gas to protect the contents, can fall under 5.',
    levers: [
      'Separate dense and bulky lines onto different handling units.',
      'Build full pallet heights rather than shipping part pallets per SKU.',
      'Check whether secondary packaging can be reduced once the pallet is wrapped.',
    ],
    pitfall:
      'Forgetting that temperature-controlled service, not class, is often the real cost driver for food. Class is only one line of the invoice.',
    oftenFixed: true,
  },
] as const;

export interface CommodityClassing {
  /** Class at the dense end of the range: the cheapest outcome. */
  lowClass: number;
  /** Class at the light end: the most expensive outcome. */
  highClass: number;
  /** True when the whole range sits in one band. */
  single: boolean;
}

/**
 * Classes implied by a commodity's density range, derived rather than stored.
 * Denser freight classes lower, so the range endpoints swap.
 */
export function classingFor(c: Commodity): CommodityClassing {
  const lowClass = bandForDensity(c.densityHigh).freightClass;
  const highClass = bandForDensity(c.densityLow).freightClass;
  return { lowClass, highClass, single: lowClass === highClass };
}

export const commodityBySlug = (slug: string): Commodity | undefined =>
  COMMODITIES.find((c) => c.slug === slug);

/** Small words that stay lowercase inside a title, but not at its start. */
const MINOR = new Set(['and', 'or', 'for', 'of', 'the', 'a', 'an', 'in', 'on', 'to']);

/**
 * Title case for page titles. Commodity names are stored in sentence case
 * because that is how they read in prose ("most machinery and machine parts
 * falls between..."), so a title needs more than an initial capital or it
 * comes out as "Machinery and machine parts".
 */
export function titleCase(name: string): string {
  return name
    .split(' ')
    .map((w, i) => (i > 0 && MINOR.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
