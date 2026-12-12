import type { BaseUnit, Quantity } from '../domain/units.js';
import type { Micro } from '../domain/money.js';
import type { AllergenProfile } from '../domain/allergens.js';

/** Where a piece of data came from. Nothing in this system asserts without one. */
export type Provenance =
  | { kind: 'invoice'; invoiceId: string; line: number }
  | { kind: 'supplier_catalog'; supplierId: string; code: string }
  | { kind: 'human'; by: string; at: string }
  | { kind: 'ai_draft'; model: string; at: string; confidence: number }
  | { kind: 'pos'; system: string; at: string }
  | { kind: 'seed' };

/**
 * An ingredient as the kitchen thinks of it: "chicken thigh, boneless", not
 * "CHICK THGH B/L 5KG CASE" (that is a SupplierProduct, below). Recipes point
 * here, so swapping suppliers does not rewrite a single recipe.
 */
export interface Ingredient {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  /** The unit recipes measure this in. */
  readonly baseUnit: BaseUnit;
  /** Grams per millilitre. Only set where it was actually established. */
  readonly densityGPerMl?: number;
  /** Grams of one item or one natural unit, where that is known. */
  readonly unitWeightG?: number;
  /**
   * Usable fraction of what you buy, 0 < yield <= 1. Bone-in thigh trimmed to
   * boneless is ~0.68; parsley picked off the stem ~0.56; whole fish to fillet
   * ~0.45. Omitted means "not established", which is not the same as 1.
   */
  readonly yieldFactor?: number;
  readonly allergens: AllergenProfile;
  readonly provenance: Provenance;
}

/** A line in a supplier's catalogue: their words, their pack, their code. */
export interface SupplierProduct {
  readonly id: string;
  readonly supplierId: string;
  /** The supplier's own article code, when the invoice carries one. */
  readonly code?: string;
  /** Exactly as written on the invoice. Never cleaned up in place. */
  readonly description: string;
  /** The pack text as written: "6x800g", "5kg", "case". */
  readonly packSpec: string;
  /** Set once a human confirms which ingredient this product is. */
  readonly ingredientId?: string;
  /** Why this product is linked to that ingredient. */
  readonly linkProvenance?: Provenance;
}

export interface Supplier {
  readonly id: string;
  readonly name: string;
  readonly country: string;
}

export interface Invoice {
  readonly id: string;
  readonly supplierId: string;
  readonly number: string;
  /** ISO date. */
  readonly date: string;
  readonly lines: readonly InvoiceLine[];
  /** Total as printed on the document, for reconciliation against the lines. */
  readonly statedTotalNet?: Micro;
  readonly provenance: Provenance;
}

export interface InvoiceLine {
  readonly line: number;
  readonly supplierProductId: string;
  /** How many packs were delivered. */
  readonly packQty: number;
  /** Net money for this line, excluding VAT. */
  readonly lineNet: Micro;
  /** True for a credit note line: a return or a price correction. */
  readonly isCredit?: boolean;
}

/**
 * A price observation, derived from an invoice line once the pack is
 * understood. This is the only place a cost enters the system.
 */
export interface PricePoint {
  readonly supplierProductId: string;
  readonly ingredientId: string;
  readonly date: string;
  /** Money per one base unit as purchased, before any yield loss. */
  readonly perBaseUnit: Micro;
  readonly baseUnit: BaseUnit;
  /** Base units bought on this line. Weights the price and drives exposure. */
  readonly baseUnitsPurchased: number;
  readonly invoiceId: string;
}

export type RecipeKind = 'dish' | 'prep';

export interface RecipeComponent {
  readonly ref:
    | { kind: 'ingredient'; id: string }
    | { kind: 'recipe'; id: string };
  /** As the recipe states it. Converted at rollup, and refused if it cannot be. */
  readonly quantity: Quantity;
  /** Optional per-recipe note: "picked", "trimmed", "reduced by half". */
  readonly note?: string;
}

export interface Recipe {
  readonly id: string;
  readonly name: string;
  readonly kind: RecipeKind;
  /**
   * What the recipe produces. For a dish this is normally 1 ea (one plate).
   * For a prep it is the batch: 4 l of stock, 2.4 kg of ragu.
   */
  readonly batchYield: Quantity;
  readonly components: readonly RecipeComponent[];
  /** Menu price including VAT, as the guest pays it. Dishes only. */
  readonly menuPriceGross?: Micro;
  /** VAT rate applied to this dish, as a fraction: 0.19 for Slovak 19%. */
  readonly vatRate?: number;
  readonly provenance: Provenance;
  /** Set when the chef has signed off the recipe as accurate. */
  readonly confirmedAt?: string;
  /** Who signed it off. A sign-off nobody's name is on is not a sign-off. */
  readonly confirmedBy?: string;
}

/** POS sales for a period: how many of each dish actually sold. */
export interface SalesLine {
  readonly recipeId: string;
  readonly quantity: number;
  readonly grossRevenue: Micro;
}

export interface Period {
  readonly from: string;
  readonly to: string;
}

/** A physical stock count, for theoretical-versus-actual variance. */
export interface StockCount {
  readonly date: string;
  readonly counts: readonly { ingredientId: string; quantity: Quantity }[];
}

export interface Restaurant {
  readonly id: string;
  readonly name: string;
  readonly country: string;
  readonly currency: 'EUR';
  /** Default VAT on dine-in food, as a fraction. */
  readonly defaultVatRate: number;
  /** What the operator is aiming at, as a fraction of net revenue. */
  readonly targetFoodCostRatio: number;
}
