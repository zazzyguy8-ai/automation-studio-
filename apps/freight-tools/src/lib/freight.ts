/**
 * Core freight calculations for US LTL shipping.
 *
 * The density scale below is the NMFTA standard density schedule as amended by
 * Docket 2025-1 (NMFTA Disposition Bulletin 1371), effective 19 July 2025. It
 * replaced the previous 11-subprovision scale by splitting the old top band
 * ("30 pcf or greater = class 60") into three: 30-35, 35-50 and 50+.
 *
 * IMPORTANT, and surfaced to the user everywhere this is used: the standard
 * density schedule is not the whole classification system. A commodity with its
 * own NMFC item may classify differently regardless of density, and an
 * individual carrier's tariff can override either. Output is an estimate, never
 * a binding class.
 *
 * Authoritative source: NMFTA ClassIT. We do not reproduce NMFC item numbers or
 * commodity descriptions anywhere in this codebase; they are NMFTA's licensed
 * publication. We implement the density arithmetic only.
 */

/** A band in the standard density schedule. `maxExclusive` of null means "and up". */
export interface DensityBand {
  readonly minInclusive: number;
  readonly maxExclusive: number | null;
  readonly freightClass: number;
}

/**
 * The 13 subprovisions, densest first. Each band includes its lower bound and
 * runs up to but NOT including the next, so exactly 15.0 pcf is class 70.
 */
export const DENSITY_SCALE: readonly DensityBand[] = [
  { minInclusive: 50, maxExclusive: null, freightClass: 50 },
  { minInclusive: 35, maxExclusive: 50, freightClass: 55 },
  { minInclusive: 30, maxExclusive: 35, freightClass: 60 },
  { minInclusive: 22.5, maxExclusive: 30, freightClass: 65 },
  { minInclusive: 15, maxExclusive: 22.5, freightClass: 70 },
  { minInclusive: 12, maxExclusive: 15, freightClass: 85 },
  { minInclusive: 10, maxExclusive: 12, freightClass: 92.5 },
  { minInclusive: 8, maxExclusive: 10, freightClass: 100 },
  { minInclusive: 6, maxExclusive: 8, freightClass: 125 },
  { minInclusive: 4, maxExclusive: 6, freightClass: 175 },
  { minInclusive: 2, maxExclusive: 4, freightClass: 250 },
  { minInclusive: 1, maxExclusive: 2, freightClass: 300 },
  { minInclusive: 0, maxExclusive: 1, freightClass: 400 },
];

/**
 * Classes that existed under the pre-2025 18-class system but are not part of
 * the current standard density schedule. They survive in legacy tariffs and in
 * commodity-specific items, which is why shippers still encounter them.
 */
export const LEGACY_ONLY_CLASSES: readonly number[] = [77.5, 110, 150, 200, 500];

export const DENSITY_SCALE_EFFECTIVE = '2025-07-19';

export type LengthUnit = 'in' | 'cm' | 'ft' | 'm';
export type WeightUnit = 'lb' | 'kg';

const TO_INCHES: Record<LengthUnit, number> = { in: 1, cm: 1 / 2.54, ft: 12, m: 39.3700787401575 };
const TO_POUNDS: Record<WeightUnit, number> = { lb: 1, kg: 2.20462262184878 };

export const toInches = (value: number, unit: LengthUnit): number => value * TO_INCHES[unit];
export const toPounds = (value: number, unit: WeightUnit): number => value * TO_POUNDS[unit];

export interface Dimensions {
  length: number;
  width: number;
  height: number;
  unit?: LengthUnit;
}

export interface Handling {
  /** Number of identical handling units (pallets, crates, cartons). */
  pieces?: number;
  weight: number;
  weightUnit?: WeightUnit;
}

export type Shipment = Dimensions & Handling;

class FreightInputError extends Error {}

function positive(value: number, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new FreightInputError(`${field} must be a number`);
  }
  if (value <= 0) throw new FreightInputError(`${field} must be greater than zero`);
  return value;
}

/**
 * Cubic feet for a shipment. Carriers measure the outermost dimensions of the
 * handling unit, so pallet overhang and the pallet deck itself count: callers
 * should pass the dimensions of the loaded, wrapped pallet.
 */
export function cubicFeet(dims: Dimensions, pieces = 1): number {
  const unit = dims.unit ?? 'in';
  const l = toInches(positive(dims.length, 'Length'), unit);
  const w = toInches(positive(dims.width, 'Width'), unit);
  const h = toInches(positive(dims.height, 'Height'), unit);
  const count = Math.max(1, Math.floor(positive(pieces, 'Pieces')));
  return (l * w * h * count) / 1728;
}

/** Density in pounds per cubic foot (pcf). */
export function density(shipment: Shipment): number {
  const pounds = toPounds(positive(shipment.weight, 'Weight'), shipment.weightUnit ?? 'lb');
  return pounds / cubicFeet(shipment, shipment.pieces ?? 1);
}

/** The band a density falls in. Densities below zero are rejected upstream. */
export function bandForDensity(pcf: number): DensityBand {
  if (!Number.isFinite(pcf) || pcf < 0) throw new FreightInputError('Density must be zero or more');
  const band = DENSITY_SCALE.find(
    (b) => pcf >= b.minInclusive && (b.maxExclusive === null || pcf < b.maxExclusive),
  );
  // The scale is exhaustive from 0 upward, so this cannot be reached; kept so a
  // future edit to DENSITY_SCALE that opens a gap fails loudly instead of
  // silently returning the wrong class.
  if (!band) throw new FreightInputError(`No density band covers ${pcf} pcf`);
  return band;
}

export const classFromDensity = (pcf: number): number => bandForDensity(pcf).freightClass;

export interface ClassResult {
  cubicFeet: number;
  density: number;
  freightClass: number;
  band: DensityBand;
  /** How far the density sits from the nearest band edge, as a fraction of the band. */
  marginToNextBand: { lower: number | null; upper: number | null };
  /** True when a small measuring error would change the class. */
  nearBandEdge: boolean;
}

/**
 * Full classification for a shipment, including how close it sits to a band
 * edge. The edge warning is the practically useful part: reclassification bills
 * overwhelmingly hit shipments that were a fraction of a pcf from the next band
 * and were measured optimistically.
 */
export function classifyShipment(shipment: Shipment): ClassResult {
  const cf = cubicFeet(shipment, shipment.pieces ?? 1);
  const pcf = density(shipment);
  const band = bandForDensity(pcf);

  const lower = pcf - band.minInclusive;
  const upper = band.maxExclusive === null ? null : band.maxExclusive - pcf;

  // "Near" means within 5% of the band's own width, or within 0.25 pcf on the
  // open-ended top band where a percentage is meaningless.
  const width = band.maxExclusive === null ? null : band.maxExclusive - band.minInclusive;
  const nearLower = width === null ? lower < 0.25 : lower / width < 0.05;
  const nearUpper = upper === null || width === null ? false : upper / width < 0.05;

  return {
    cubicFeet: cf,
    density: pcf,
    freightClass: band.freightClass,
    band,
    marginToNextBand: { lower, upper },
    nearBandEdge: nearLower || nearUpper,
  };
}

/**
 * The weight a shipment would need in order to reach the next densest class.
 * Shippers use this to decide whether consolidating two pallets into one pays.
 */
export function weightForClass(dims: Dimensions, targetClass: number, pieces = 1): number | null {
  const band = DENSITY_SCALE.find((b) => b.freightClass === targetClass);
  if (!band) return null;
  return band.minInclusive * cubicFeet(dims, pieces);
}

/* ------------------------------------------------------------------ *
 * Dimensional and chargeable weight (air, courier, and ocean LCL)
 * ------------------------------------------------------------------ */

/**
 * Volumetric divisors. These are commercial conventions set by the carrier or
 * by IATA, not by NMFTA, and they do change: always confirm against the rate
 * agreement in force.
 */
export const DIM_DIVISORS = {
  /** IATA air freight standard: 6000 cm3/kg, equivalently 166 in3/lb. */
  air_iata: { label: 'Air freight (IATA 1:6000)', divisorCuIn: 166, divisorCuCm: 6000 },
  /** Common courier express divisor for international air. */
  courier_139: { label: 'Courier / express (1:139)', divisorCuIn: 139, divisorCuCm: 5000 },
  courier_166: { label: 'Courier domestic (1:166)', divisorCuIn: 166, divisorCuCm: 6000 },
  /** Ocean LCL is normally billed per cubic metre or revenue ton instead. */
  ocean_lcl: { label: 'Ocean LCL (1 cbm : 1000 kg)', divisorCuIn: null, divisorCuCm: 1000 },
} as const;

export type DimBasis = keyof typeof DIM_DIVISORS;

export interface ChargeableWeightResult {
  actualWeightLb: number;
  actualWeightKg: number;
  volumetricWeightLb: number | null;
  volumetricWeightKg: number;
  chargeableWeightLb: number | null;
  chargeableWeightKg: number;
  /** Which of the two the carrier will bill on. */
  billedOn: 'actual' | 'volumetric' | 'equal';
  cubicMetres: number;
  cubicFeet: number;
}

export function chargeableWeight(shipment: Shipment, basis: DimBasis = 'air_iata'): ChargeableWeightResult {
  const unit = shipment.unit ?? 'in';
  const pieces = Math.max(1, Math.floor(shipment.pieces ?? 1));
  const cmPerUnit = TO_INCHES[unit] * 2.54;

  const lcm = positive(shipment.length, 'Length') * cmPerUnit;
  const wcm = positive(shipment.width, 'Width') * cmPerUnit;
  const hcm = positive(shipment.height, 'Height') * cmPerUnit;
  const cuCm = lcm * wcm * hcm * pieces;

  const actualKg =
    positive(shipment.weight, 'Weight') / (shipment.weightUnit === 'kg' ? 1 : TO_POUNDS.kg);
  const actualLb = actualKg * TO_POUNDS.kg;

  const d = DIM_DIVISORS[basis];
  const volKg = basis === 'ocean_lcl' ? (cuCm / 1_000_000) * 1000 : cuCm / d.divisorCuCm;
  const volLb = d.divisorCuIn === null ? null : (cuCm / 16.387064) / d.divisorCuIn;

  const chargeableKg = Math.max(actualKg, volKg);
  const diff = Math.abs(actualKg - volKg);

  return {
    actualWeightLb: actualLb,
    actualWeightKg: actualKg,
    volumetricWeightLb: volLb,
    volumetricWeightKg: volKg,
    chargeableWeightLb: volLb === null ? null : Math.max(actualLb, volLb),
    chargeableWeightKg: chargeableKg,
    billedOn: diff < 1e-9 ? 'equal' : volKg > actualKg ? 'volumetric' : 'actual',
    cubicMetres: cuCm / 1_000_000,
    cubicFeet: cuCm / 28316.846592,
  };
}

/* ------------------------------------------------------------------ *
 * Linear feet - the other thing that silently reprices an LTL shipment
 * ------------------------------------------------------------------ */

/** Standard dry van usable deck length, in feet. */
export const TRAILER_DECK_FT = { '48': 48, '53': 53 } as const;

export interface LinearFeetResult {
  linearFeet: number;
  palletsPerRow: number;
  rows: number;
  /** Most LTL tariffs add a charge or reclassify past this many linear feet. */
  exceedsLinearFootRule: boolean;
  threshold: number;
}

/**
 * Linear feet consumed on the trailer deck. Pallets are assumed loaded in their
 * given orientation, two across a 96-inch-wide deck where they fit.
 */
export function linearFeet(
  dims: Dimensions,
  pieces: number,
  opts: { deckWidthIn?: number; stackable?: boolean; thresholdFt?: number } = {},
): LinearFeetResult {
  const unit = dims.unit ?? 'in';
  const deckWidth = opts.deckWidthIn ?? 96;
  const threshold = opts.thresholdFt ?? 12;

  const l = toInches(positive(dims.length, 'Length'), unit);
  const w = toInches(positive(dims.width, 'Width'), unit);
  const count = Math.max(1, Math.floor(positive(pieces, 'Pieces')));

  // Try both orientations and keep whichever fits more units across the deck.
  const acrossByWidth = Math.floor(deckWidth / w);
  const acrossByLength = Math.floor(deckWidth / l);
  const perRow = Math.max(1, acrossByWidth, acrossByLength);
  const depthIn = acrossByWidth >= acrossByLength ? l : w;

  const effectiveUnits = opts.stackable ? Math.ceil(count / 2) : count;
  const rows = Math.ceil(effectiveUnits / perRow);
  const feet = (rows * depthIn) / 12;

  return {
    linearFeet: Math.round(feet * 100) / 100,
    palletsPerRow: perRow,
    rows,
    exceedsLinearFootRule: feet > threshold,
    threshold,
  };
}

/* ------------------------------------------------------------------ *
 * Formatting
 * ------------------------------------------------------------------ */

export function formatClass(freightClass: number): string {
  return Number.isInteger(freightClass) ? String(freightClass) : freightClass.toFixed(1);
}

export function describeBand(band: DensityBand): string {
  if (band.maxExclusive === null) return `${band.minInclusive} pcf or greater`;
  if (band.minInclusive === 0) return `Less than ${band.maxExclusive} pcf`;
  return `${band.minInclusive} but less than ${band.maxExclusive} pcf`;
}

export const round = (value: number, places = 2): number => {
  const f = 10 ** places;
  return Math.round(value * f) / f;
};
