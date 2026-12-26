/**
 * Pallet and container loading estimates.
 *
 * These are deliberately simple orthogonal block-stack calculations, not a 3D
 * bin packer. Every caller must say so: a real load plan accounts for mixed
 * SKUs, weight distribution, axle limits and whether the freight can take
 * weight on top. What this gives you is the figure you need to decide whether a
 * shipment is one pallet or three, which is the question people actually arrive
 * with.
 *
 * Equipment dimensions are typical internals. They vary between units, and a
 * reefer or a container with a damaged floor will measure less.
 */

export interface Box {
  length: number;
  width: number;
  height: number;
}

export interface PalletSpec extends Box {
  /** Height of the empty pallet deck, included in the loaded height. */
  deckHeight: number;
}

/** Common pallet footprints, in inches. */
export const PALLETS: Record<string, PalletSpec & { label: string }> = {
  us48x40: { label: 'US standard 48 × 40 in', length: 48, width: 40, height: 0, deckHeight: 5.5 },
  euro: { label: 'Euro EUR-1 47.2 × 31.5 in (120 × 80 cm)', length: 47.24, width: 31.5, height: 0, deckHeight: 5.7 },
  eur2: { label: 'Euro EUR-2 47.2 × 39.4 in (120 × 100 cm)', length: 47.24, width: 39.37, height: 0, deckHeight: 5.7 },
  us48x48: { label: 'US 48 × 48 in', length: 48, width: 48, height: 0, deckHeight: 5.5 },
};

/** Typical internal loading dimensions, in inches. */
export const EQUIPMENT: Record<string, Box & { label: string; note: string }> = {
  trailer53: {
    label: "53 ft dry van",
    length: 630,
    width: 98,
    height: 110,
    note: 'Typical internal. Door opening is usually lower than the deck height.',
  },
  trailer48: {
    label: '48 ft dry van',
    length: 578,
    width: 98,
    height: 108,
    note: 'Typical internal.',
  },
  container20: {
    label: "20 ft container",
    length: 232,
    width: 92,
    height: 94,
    note: 'Typical internal for a standard dry box.',
  },
  container40: {
    label: '40 ft container',
    length: 474,
    width: 92,
    height: 94,
    note: 'Typical internal for a standard dry box.',
  },
  container40hc: {
    label: '40 ft high cube container',
    length: 474,
    width: 92,
    height: 106,
    note: 'Typical internal. One foot more headroom than a standard 40 ft.',
  },
};

export interface FloorFit {
  /** Units across the width in the better of the two orientations. */
  perRow: number;
  rows: number;
  total: number;
  /** Which way round the unit was laid to achieve it. */
  orientation: 'lengthwise' | 'crosswise';
  /** Floor area used as a fraction of the floor available. */
  floorUtilisation: number;
}

/**
 * How many rectangles fit on a rectangular floor, testing both orthogonal
 * orientations as a whole and keeping the better. It does not mix orientations
 * within one load, which a human loader would: treat the result as a
 * conservative floor.
 */
export function floorFit(unit: { length: number; width: number }, floor: { length: number; width: number }): FloorFit {
  const option = (l: number, w: number, orientation: 'lengthwise' | 'crosswise'): FloorFit => {
    const perRow = Math.floor(floor.width / w);
    const rows = Math.floor(floor.length / l);
    const total = perRow * rows;
    return {
      perRow,
      rows,
      total,
      orientation,
      floorUtilisation: total > 0 ? (total * l * w) / (floor.length * floor.width) : 0,
    };
  };

  const a = option(unit.length, unit.width, 'lengthwise');
  const b = option(unit.width, unit.length, 'crosswise');
  return b.total > a.total ? b : a;
}

export interface CartonsOnPallet {
  perLayer: number;
  layers: number;
  total: number;
  loadedHeight: number;
  orientation: 'lengthwise' | 'crosswise';
  /** Height left unused under the cap. Large values mean a taller build pays. */
  unusedHeight: number;
}

/**
 * Cartons on one pallet, stacked in uniform layers up to a maximum loaded
 * height (pallet deck included). Cartons are assumed loaded upright.
 */
export function cartonsOnPallet(
  carton: Box,
  pallet: PalletSpec,
  maxLoadedHeight: number,
): CartonsOnPallet {
  const fit = floorFit(carton, pallet);
  const usableHeight = maxLoadedHeight - pallet.deckHeight;
  const layers = Math.max(0, Math.floor(usableHeight / carton.height));
  const loadedHeight = pallet.deckHeight + layers * carton.height;

  return {
    perLayer: fit.total,
    layers,
    total: fit.total * layers,
    loadedHeight,
    orientation: fit.orientation,
    unusedHeight: Math.max(0, maxLoadedHeight - loadedHeight),
  };
}

export interface PalletsInEquipment {
  floor: number;
  /** Doubled when the load is stackable and headroom allows a second tier. */
  total: number;
  tiers: number;
  perRow: number;
  rows: number;
  orientation: 'lengthwise' | 'crosswise';
  floorUtilisation: number;
  /** Headroom left over above the top tier, in inches. */
  headroom: number;
}

export function palletsInEquipment(
  pallet: { length: number; width: number },
  loadedHeight: number,
  equipment: Box,
  stackable: boolean,
): PalletsInEquipment {
  const fit = floorFit(pallet, equipment);
  const tiers = stackable ? Math.max(1, Math.floor(equipment.height / loadedHeight)) : 1;

  return {
    floor: fit.total,
    total: fit.total * tiers,
    tiers,
    perRow: fit.perRow,
    rows: fit.rows,
    orientation: fit.orientation,
    floorUtilisation: fit.floorUtilisation,
    headroom: equipment.height - tiers * loadedHeight,
  };
}
