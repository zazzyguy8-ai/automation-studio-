import { z } from 'zod';
import { callTool, hasKey, DEFAULT_MODEL, NoKeyError } from './anthropic.js';
import { parseNumber, parsePack } from '../domain/units.js';
import { eur, type Micro } from '../domain/money.js';
import { matchProduct, suggestIngredient, type ProductMatch, type IngredientSuggestion } from './match.js';
import type { SupplierProduct, Ingredient, Provenance } from '../catalog/types.js';

/**
 * Getting an invoice into the system.
 *
 * This is the step that decides whether any of the rest ever happens. A
 * restaurant receives somewhere between five and thirty supplier invoices a
 * week, each with ten to forty lines, in a layout that is the supplier's own.
 * Typing them is hours a week that nobody has, which is why most kitchens have
 * no price history and therefore no idea what anything costs today.
 *
 * So the model reads the document and proposes lines. It does not commit them.
 * Each line comes back with the text it was read from and a confidence, the
 * arithmetic is re-checked against the stated total deterministically, and the
 * screen a human sees is a confirmation, not a form.
 */

export interface DraftLine {
  readonly line: number;
  /** Exactly as printed. Never cleaned up. */
  readonly rawDescription: string;
  readonly code?: string;
  readonly packSpec?: string;
  readonly packQty: number;
  readonly lineNet: Micro;
  readonly isCredit: boolean;
  /** 0 to 1, the reader's confidence in this line. */
  readonly confidence: number;
  /** Existing products this might be. */
  readonly productMatches: readonly ProductMatch[];
  /** If the product is new, which ingredient it might be. */
  readonly ingredientSuggestions: readonly IngredientSuggestion[];
  /** Anything the reader wants a human to look at. */
  readonly flags: readonly string[];
}

export interface InvoiceDraft {
  readonly supplierName?: string;
  readonly invoiceNumber?: string;
  readonly date?: string;
  readonly lines: readonly DraftLine[];
  readonly statedTotalNet?: Micro;
  /** Lines summed. Compared against the stated total below. */
  readonly computedTotalNet: Micro;
  readonly reconciliation: Reconciliation;
  readonly provenance: Provenance;
  readonly readBy: 'claude' | 'pattern';
}

export type Reconciliation =
  | { readonly ok: true; readonly note: string }
  | { readonly ok: false; readonly difference: Micro; readonly note: string };

/**
 * Check the lines against the total printed on the document.
 *
 * This is the whole reason an invoice can be read by a model at all. The
 * document carries its own checksum: if the lines sum to the stated total, the
 * reading is almost certainly right, and if they do not, something was misread
 * and a human must look. A reader with no checksum would need to be trusted;
 * this one can be verified.
 */
export function reconcile(lines: readonly DraftLine[], statedTotalNet?: Micro): Reconciliation {
  const computed = lines.reduce((a, l) => a + l.lineNet, 0);
  if (statedTotalNet === undefined) {
    return {
      ok: false,
      difference: 0,
      note: 'The document states no net total, so the lines cannot be checked against anything. Confirm them by eye.',
    };
  }
  const difference = computed - statedTotalNet;
  // Two cents of rounding across a long invoice is the document's own rounding,
  // not a misreading.
  if (Math.abs(difference) <= 20_000) {
    return { ok: true, note: 'Lines sum to the stated net total.' };
  }
  return {
    ok: false,
    difference,
    note:
      `Lines sum to ${(computed / 1_000_000).toFixed(2)} but the document states ` +
      `${(statedTotalNet / 1_000_000).toFixed(2)}. A line is missing, doubled or misread.`,
  };
}

const DraftLineSchema = z.object({
  line: z.number().int().positive(),
  raw_description: z.string().min(1),
  code: z.string().optional(),
  pack_spec: z.string().optional(),
  pack_quantity: z.number().positive(),
  line_net_eur: z.number(),
  is_credit: z.boolean(),
  confidence: z.number().min(0).max(1),
  flags: z.array(z.string()),
});

const InvoiceSchema = z.object({
  supplier_name: z.string().optional(),
  invoice_number: z.string().optional(),
  date: z.string().optional(),
  stated_total_net_eur: z.number().optional(),
  lines: z.array(DraftLineSchema),
});

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    supplier_name: { type: 'string', description: 'Supplier as printed on the document.' },
    invoice_number: { type: 'string' },
    date: { type: 'string', description: 'Invoice date as YYYY-MM-DD.' },
    stated_total_net_eur: {
      type: 'number',
      description:
        'The net total (excluding VAT) printed on the document. Omit entirely if the document does not state one. Never calculate it yourself.',
    },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          line: { type: 'integer', description: 'Position on the invoice, starting at 1.' },
          raw_description: {
            type: 'string',
            description: 'The product description exactly as printed, including abbreviations and capitals. Do not tidy, translate or expand it.',
          },
          code: { type: 'string', description: "The supplier's article code for this line, if printed." },
          pack_spec: {
            type: 'string',
            description: 'The pack size exactly as printed: "5kg", "6x800g", "2,5 l", "12 ks". Omit if the line does not state one.',
          },
          pack_quantity: { type: 'number', description: 'How many of that pack were delivered.' },
          line_net_eur: {
            type: 'number',
            description: 'Net money for this line excluding VAT, as printed. Negative for a credit or return.',
          },
          is_credit: { type: 'boolean', description: 'True if this line is a credit, return or rebate.' },
          confidence: {
            type: 'number',
            description: 'Your confidence in this line, 0 to 1. Use below 0.8 whenever the print is unclear, a column is ambiguous, or you had to choose between readings.',
          },
          flags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Short notes for the human checking this line. Anything you were unsure of belongs here.',
          },
        },
        required: ['line', 'raw_description', 'pack_quantity', 'line_net_eur', 'is_credit', 'confidence', 'flags'],
      },
    },
  },
  required: ['lines'],
};

const SYSTEM = `You read supplier invoices for a restaurant's costing system.

Transcribe what is on the document. You are not interpreting it.

Rules, in order of importance:

1. Never invent a number. If a quantity, pack size or price is not legible or
   not present, omit the field and say so in flags. A missing field is handled
   gracefully downstream; a plausible invented one corrupts a price history and
   then every recipe that draws on it, while still looking reasonable.

2. Copy descriptions verbatim, including abbreviations, capitals and spelling
   mistakes. They are how this supplier's lines are matched to the catalogue
   across invoices. "KURACIE STEHNA S KOSTOU CHLAD." must not become
   "chicken thighs, bone-in, chilled".

3. Net, not gross. Restaurant invoices in this market print both. If you cannot
   tell which column is which, flag it rather than choosing.

4. Credits and returns carry a negative line_net_eur and is_credit true. They
   are common at the bottom of a delivery note and must not be read as purchases.

5. Confidence is a real signal, not a formality. Below 0.8 means a human will
   check this line before it is stored, which is the correct outcome whenever
   you had to guess.`;

export interface ReadInvoiceOptions {
  readonly text?: string;
  readonly images?: readonly { media_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }[];
  readonly supplierId: string;
  readonly products: readonly SupplierProduct[];
  readonly ingredients: readonly Ingredient[];
}

/** Read an invoice with Claude, falling back to patterns when there is no key. */
export async function readInvoice(options: ReadInvoiceOptions): Promise<InvoiceDraft> {
  if (!hasKey()) {
    if (!options.text) throw new NoKeyError();
    return readInvoiceByPattern(options.text, options);
  }

  const parsed = await callTool({
    system: SYSTEM,
    prompt: options.text
      ? `Read this supplier invoice.\n\n---\n${options.text}\n---`
      : 'Read this supplier invoice.',
    toolName: 'record_invoice',
    toolDescription: 'Record the lines of a supplier invoice exactly as printed.',
    inputSchema: INPUT_SCHEMA,
    validator: InvoiceSchema,
    ...(options.images ? { images: options.images } : {}),
  });

  const lines = parsed.lines.map((l) =>
    enrich(
      {
        line: l.line,
        rawDescription: l.raw_description,
        ...(l.code ? { code: l.code } : {}),
        ...(l.pack_spec ? { packSpec: l.pack_spec } : {}),
        packQty: l.pack_quantity,
        lineNet: eur(l.line_net_eur),
        isCredit: l.is_credit,
        confidence: l.confidence,
        productMatches: [],
        ingredientSuggestions: [],
        flags: l.flags,
      },
      options,
    ),
  );

  const statedTotal = parsed.stated_total_net_eur !== undefined
    ? eur(parsed.stated_total_net_eur)
    : undefined;

  return {
    ...(parsed.supplier_name ? { supplierName: parsed.supplier_name } : {}),
    ...(parsed.invoice_number ? { invoiceNumber: parsed.invoice_number } : {}),
    ...(parsed.date ? { date: parsed.date } : {}),
    lines,
    ...(statedTotal !== undefined ? { statedTotalNet: statedTotal } : {}),
    computedTotalNet: lines.reduce((a, l) => a + l.lineNet, 0),
    reconciliation: reconcile(lines, statedTotal),
    provenance: {
      kind: 'ai_draft',
      model: process.env.MISE_MODEL ?? DEFAULT_MODEL,
      at: new Date().toISOString(),
      confidence: lines.length > 0 ? lines.reduce((a, l) => a + l.confidence, 0) / lines.length : 0,
    },
    readBy: 'claude',
  };
}

/**
 * Read a plain-text invoice without a model.
 *
 * Deliberately conservative: it handles the common shape of a tabular export
 * (code, description, pack, quantity, line total) and gives up loudly on
 * anything else. It exists so the pipeline runs and the tests are reproducible
 * without an API key, not as a substitute -- a model reads layouts, and this
 * matches one.
 */
export function readInvoiceByPattern(text: string, options: ReadInvoiceOptions): InvoiceDraft {
  const lines: DraftLine[] = [];
  let invoiceNumber: string | undefined;
  let date: string | undefined;
  let statedTotalNet: Micro | undefined;
  let lineNo = 0;

  for (const raw of text.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;

    const numberMatch = /(?:invoice|fakt[uú]ra|doklad)[^A-Z0-9]*([A-Z0-9][A-Z0-9/-]{3,})/i.exec(row);
    if (numberMatch && !invoiceNumber) { invoiceNumber = numberMatch[1]; continue; }

    const dateMatch = /(\d{4}-\d{2}-\d{2})|(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/.exec(row);
    if (dateMatch && !date && /d[aá]tum|date/i.test(row)) {
      date = dateMatch[1]
        ?? `${dateMatch[4]}-${dateMatch[3]!.padStart(2, '0')}-${dateMatch[2]!.padStart(2, '0')}`;
      continue;
    }

    const totalMatch = /(?:total|spolu|celkom|zaklad dane|základ dane)[^0-9-]*(-?[0-9][0-9 .,]*)/i.exec(row);
    if (totalMatch && statedTotalNet === undefined) {
      const value = parseNumber(totalMatch[1]!.replace(/\s/g, ''));
      if (value !== null) { statedTotalNet = eur(value); continue; }
    }

    // A product line: ends in a money amount, and has a description before it.
    const cells = row.split(/\s{2,}|\t|\s?\|\s?/).map((c) => c.trim()).filter(Boolean);
    if (cells.length < 3) continue;
    const lastCell = cells[cells.length - 1]!;
    const amount = parseNumber(lastCell.replace(/[^0-9.,-]/g, ''));
    if (amount === null) continue;

    const description = cells.find((c) => /[a-zA-ZÀ-ſ]{3,}/.test(c));
    if (!description) continue;

    // An article code: a short alphanumeric token before the description.
    const codeCell = cells
      .slice(0, cells.indexOf(description))
      .find((c) => /^[A-Z]{1,4}[-/ ]?[0-9][A-Z0-9-]*$/i.test(c) && c.length <= 16);

    const packCell = cells.find(
      (c) => c !== description && c !== codeCell && parsePack(c).ok,
    );

    // Quantity and unit price sit in adjacent unlabelled columns and look
    // identical. Rather than guess which is which, find the pair whose product
    // is the line total: the document states its own arithmetic, and this is
    // the same reasoning the invoice-level reconciliation uses.
    const numeric = cells
      .slice(0, -1)
      .filter((c) => c !== packCell && c !== codeCell)
      .map((c) => parseNumber(c))
      .filter((n) => n !== null && n !== 0) as number[];

    const inferred = inferPackQuantity(numeric, amount);
    const packQty = inferred ?? 1;

    const flags = ['read by pattern matching rather than by Claude; check every field'];
    if (!packCell) flags.push('no pack size found on this line');
    if (inferred === null && numeric.length > 1) {
      flags.push(
        'could not tell the quantity column from the unit-price column; assumed a quantity of 1',
      );
    }

    lines.push(
      enrich(
        {
          line: ++lineNo,
          rawDescription: description,
          ...(codeCell ? { code: codeCell } : {}),
          ...(packCell ? { packSpec: packCell } : {}),
          packQty,
          lineNet: eur(amount),
          isCredit: amount < 0 || /dobropis|credit|storno/i.test(row),
          confidence: packCell && inferred !== null ? 0.62 : packCell ? 0.5 : 0.35,
          productMatches: [],
          ingredientSuggestions: [],
          flags,
        },
        options,
      ),
    );
  }

  return {
    ...(invoiceNumber ? { invoiceNumber } : {}),
    ...(date ? { date } : {}),
    lines,
    ...(statedTotalNet !== undefined ? { statedTotalNet } : {}),
    computedTotalNet: lines.reduce((a, l) => a + l.lineNet, 0),
    reconciliation: reconcile(lines, statedTotalNet),
    provenance: { kind: 'human', by: 'pattern reader', at: new Date().toISOString() },
    readBy: 'pattern',
  };
}

/**
 * Which of these numbers is the quantity?
 *
 * Given a line's numeric cells and its total, find a value q such that q times
 * one of the others equals the total. An invoice line states its own
 * arithmetic, so the quantity can be recovered rather than guessed. Returns
 * null when nothing fits, which becomes a flag rather than a silent fallback.
 */
export function inferPackQuantity(numeric: readonly number[], total: number): number | null {
  const target = Math.abs(total);
  if (target === 0) return null;
  const candidates: number[] = [];

  for (let i = 0; i < numeric.length; i++) {
    for (let j = 0; j < numeric.length; j++) {
      if (i === j) continue;
      const q = numeric[i]!;
      const price = numeric[j]!;
      // A cent of rounding on a line total is the document's own rounding.
      if (Math.abs(Math.abs(q * price) - target) <= 0.011) candidates.push(Math.abs(q));
    }
  }

  if (candidates.length === 0) {
    // A quantity of one, with the unit price equal to the line total.
    const single = numeric.some((n) => Math.abs(Math.abs(n) - target) <= 0.011);
    return single ? 1 : null;
  }

  // A quantity counts packs, so prefer a whole number, then the smaller one.
  const whole = candidates.filter((c) => Number.isInteger(c));
  const pool = whole.length > 0 ? whole : candidates;
  return Math.min(...pool);
}

/** Attach catalogue matches and any arithmetic worries to a drafted line. */
function enrich(line: DraftLine, options: ReadInvoiceOptions): DraftLine {
  const matches = matchProduct(
    {
      supplierId: options.supplierId,
      description: line.rawDescription,
      ...(line.code ? { code: line.code } : {}),
    },
    options.products,
  );

  const flags = [...line.flags];
  const suggestions = matches.length === 0
    ? suggestIngredient(line.rawDescription, options.ingredients)
    : [];

  if (matches.length === 0) {
    flags.push('no existing product from this supplier looks like this line');
  } else if (matches[0]!.basis === 'token_overlap') {
    flags.push(`best match is a word-overlap guess (${Math.round(matches[0]!.score * 100)}%), so it needs confirming`);
  }

  // The pack has to be readable before a price per unit can exist at all.
  if (line.packSpec) {
    const pack = parsePack(line.packSpec);
    if (!pack.ok) flags.push(`pack size unreadable: ${pack.reason}`);
  }

  if (!line.isCredit && line.lineNet < 0) {
    flags.push('negative amount on a line not marked as a credit');
  }

  return { ...line, productMatches: matches, ingredientSuggestions: suggestions, flags };
}
