/**
 * LTL shipping glossary.
 *
 * `see` entries name other terms by slug. A test asserts every one resolves,
 * so a renamed term cannot leave a dangling cross-reference behind.
 */
export interface Term {
  slug: string;
  term: string;
  also?: string;
  definition: string;
  see?: string[];
}

export const GLOSSARY: Term[] = [
  {
    slug: 'accessorial',
    term: 'Accessorial',
    definition:
      'Any service beyond a forklift at both ends: liftgate, residential, inside delivery, limited access, appointment. The base rate covers none of them.',
    see: ['liftgate', 'limited-access', 'tariff'],
  },
  {
    slug: 'bill-of-lading',
    term: 'Bill of lading',
    also: 'BOL',
    definition:
      'A receipt that the carrier took the freight, a contract of carriage, and a document of title, all in one. The shipper prepares it, so the shipper owns the accuracy of the weight, dimensions and class on it.',
    see: ['handling-unit', 'declared-value'],
  },
  {
    slug: 'blind-shipment',
    term: 'Blind shipment',
    definition:
      'A shipment where the shipper and consignee are deliberately kept from seeing each other, usually so a reseller is not disintermediated. It requires two sets of paperwork and is quoted as a service.',
  },
  {
    slug: 'cbm',
    term: 'CBM',
    also: 'Cubic metre',
    definition:
      'Volume in cubic metres: length × width × height in metres. The billing unit for ocean LCL, and the usual way volume is quoted outside the United States.',
    see: ['chargeable-weight', 'lcl'],
  },
  {
    slug: 'chargeable-weight',
    term: 'Chargeable weight',
    definition:
      'The greater of actual weight and dimensional weight. It exists because vehicles run out of space before they run out of payload.',
    see: ['dimensional-weight', 'cbm'],
  },
  {
    slug: 'classit',
    term: 'ClassIT',
    definition:
      'NMFTA\u2019s subscription lookup for NMFC item numbers and classifications. It is the authoritative source; a density calculator, including this site\u2019s, is an estimate against it.',
    see: ['nmfc', 'freight-class'],
  },
  {
    slug: 'consignee',
    term: 'Consignee',
    definition: 'The party receiving the freight. Not necessarily the party paying for it.',
    see: ['bill-of-lading', 'prepaid-collect'],
  },
  {
    slug: 'cube-out',
    term: 'Cube out',
    definition:
      'To fill a vehicle\u2019s space before reaching its weight limit. The opposite of weighing out, and the reason density-based pricing exists at all.',
    see: ['density', 'linear-foot-rule'],
  },
  {
    slug: 'declared-value',
    term: 'Declared value',
    definition:
      'The value stated on the bill of lading, which sets the ceiling on carrier liability. Left blank, liability falls back to a limit per pound that is usually far below what the goods are worth.',
    see: ['bill-of-lading'],
  },
  {
    slug: 'density',
    term: 'Density',
    definition:
      'Weight divided by volume, in pounds per cubic foot. Since July 2025 it is what determines freight class for most commodities, which makes it the one number worth influencing.',
    see: ['freight-class', 'cube-out'],
  },
  {
    slug: 'detention',
    term: 'Detention',
    definition:
      'A charge for holding the vehicle beyond the free loading or unloading period. Billed by the hour, and measured from arrival rather than from your readiness.',
    see: ['accessorial'],
  },
  {
    slug: 'dimensional-weight',
    term: 'Dimensional weight',
    also: 'DIM weight',
    definition:
      'Volume converted into a billable weight by dividing by a divisor set in the carrier\u2019s contract. A smaller divisor produces a larger weight, so the number is worth negotiating.',
    see: ['chargeable-weight', 'density'],
  },
  {
    slug: 'dunnage',
    term: 'Dunnage',
    definition:
      'Packing material used to brace and protect freight in transit: airbags, corner boards, blocking, bracing. It counts in the weight and often in the dimensions.',
  },
  {
    slug: 'freight-class',
    term: 'Freight class',
    definition:
      'The NMFC rating that prices LTL freight, running from 50 to 400 on the current scale. Mostly a density outcome, with handling, stowability and liability folded in.',
    see: ['density', 'nmfc', 'classit'],
  },
  {
    slug: 'ftl',
    term: 'FTL',
    also: 'Full truckload',
    definition:
      'One shipper\u2019s freight filling a vehicle, priced per mile rather than by class. It becomes competitive with LTL at roughly six pallets or ten linear feet.',
    see: ['ltl', 'linear-foot-rule'],
  },
  {
    slug: 'handling-unit',
    term: 'Handling unit',
    definition:
      'What the carrier physically moves: four pallets, not the four hundred cartons on them. Counting cartons instead is one of the commonest bill of lading errors.',
    see: ['bill-of-lading', 'pallet'],
  },
  {
    slug: 'lcl',
    term: 'LCL',
    also: 'Less than container load',
    definition:
      'Ocean freight consolidated with other shippers\u2019 cargo, billed per cubic metre or revenue ton, whichever is greater.',
    see: ['cbm'],
  },
  {
    slug: 'liftgate',
    term: 'Liftgate',
    definition:
      'A powered platform on the vehicle, needed wherever there is no dock or forklift. One of the most frequent surprise charges, because consignees say they can unload without having the equipment to.',
    see: ['accessorial'],
  },
  {
    slug: 'limited-access',
    term: 'Limited access',
    definition:
      'A location the carrier judges slow to serve: schools, military sites, construction sites, places of worship, self-storage, mines. It is the carrier\u2019s determination, not the shipper\u2019s.',
    see: ['accessorial'],
  },
  {
    slug: 'linear-foot-rule',
    term: 'Linear foot rule',
    definition:
      'Past a threshold of deck length, typically around 12 feet, class-based rating can stop applying and the shipment is priced on the space it occupies instead.',
    see: ['cube-out', 'ftl'],
  },
  {
    slug: 'ltl',
    term: 'LTL',
    also: 'Less than truckload',
    definition:
      'Freight too large for parcel and too small to fill a vehicle, consolidated with other shippers\u2019 freight and priced by class, weight and distance.',
    see: ['ftl', 'freight-class'],
  },
  {
    slug: 'nmfc',
    term: 'NMFC',
    also: 'National Motor Freight Classification',
    definition:
      'NMFTA\u2019s classification of commodities for LTL freight. It is a licensed publication: item numbers and commodity descriptions are not free to republish, which is why this site computes from density and links ClassIT as the authority.',
    see: ['classit', 'freight-class'],
  },
  {
    slug: 'pallet',
    term: 'Pallet',
    definition:
      'The platform freight is built on. A standard US pallet is 48 × 40 inches with a deck about 5.5 inches tall, and that deck is part of your shipment height.',
    see: ['handling-unit'],
  },
  {
    slug: 'pcf',
    term: 'PCF',
    also: 'Pounds per cubic foot',
    definition: 'The unit density is measured in, and the input to the class lookup.',
    see: ['density'],
  },
  {
    slug: 'pod',
    term: 'POD',
    also: 'Proof of delivery',
    definition:
      'The signed delivery receipt. A clean signature is evidence the freight arrived in good order, which makes a later concealed-damage claim considerably harder to win.',
    see: ['bill-of-lading'],
  },
  {
    slug: 'prepaid-collect',
    term: 'Prepaid and collect',
    definition:
      'Who pays the freight charges: prepaid is the shipper, collect is the consignee, third-party billing is someone else entirely. Getting it wrong sends the invoice to the wrong company.',
    see: ['bill-of-lading', 'consignee'],
  },
  {
    slug: 'reclassification',
    term: 'Reclassification',
    definition:
      'A carrier correction after measuring or weighing the freight, replacing your declared class with theirs and adding a correction fee. Nearly always traceable to measuring before wrapping.',
    see: ['reweigh', 'freight-class'],
  },
  {
    slug: 'reweigh',
    term: 'Reweigh',
    definition:
      'A correction where the certified scale disagreed with the declared weight beyond tolerance. Estimated weights fail this routinely; packing-list weights omit the pallet.',
    see: ['reclassification'],
  },
  {
    slug: 'stowability',
    term: 'Stowability',
    definition:
      'How easily freight loads alongside other freight. Hazardous, oversized, protruding or non-stackable goods are harder to stow and are rated accordingly.',
    see: ['freight-class'],
  },
  {
    slug: 'tariff',
    term: 'Tariff',
    definition:
      'The carrier\u2019s published terms and charges. It governs accessorial pricing, free time, liability limits and much else, and it beats anything written on a website, including this one.',
    see: ['accessorial'],
  },
  {
    slug: 'terminal',
    term: 'Terminal',
    definition:
      'A carrier facility where freight is cross-docked between vehicles. Each terminal a shipment passes through is another handling, which is why LTL transit times are measured in days.',
  },
  {
    slug: 'tonu',
    term: 'TONU',
    also: 'Truck ordered not used',
    definition:
      'A charge when a vehicle was dispatched and the shipment was not there to load. Priced as a dry run.',
    see: ['accessorial'],
  },
];

export function termBySlug(slug: string): Term | undefined {
  return GLOSSARY.find((t) => t.slug === slug);
}
