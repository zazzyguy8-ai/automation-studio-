import { requireDataset, buildWorkspace, pricePointsInPeriod, type Workspace } from '../store/index.js';
import { analyseMenu, type MenuAnalysis } from '../analysis/menu.js';
import { analyseVariance, type VarianceReport } from '../analysis/variance.js';
import { detectPriceMoves, detectSupplierSpread, type PriceMove, type SupplierSpread } from '../costing/price.js';
import { percentOf, type Micro } from '../domain/money.js';
import type { Period } from '../catalog/types.js';

/**
 * Everything the pages read, assembled once per request.
 *
 * The web layer does no analysis of its own. It renders what the CLI prints,
 * from the same functions, so the two can never tell an operator different
 * things about the same month.
 */

export interface View {
  readonly ws: Workspace;
  readonly period: Period;
  readonly menu: MenuAnalysis;
  readonly variance: VarianceReport | null;
  readonly moves: readonly PriceMove[];
  readonly spread: readonly SupplierSpread[];
  /** Food cost once the stock movement is taken into account. */
  readonly actualFoodCostPercent: number | null;
  /** Theoretical plus variance, annualised. */
  readonly varianceAnnual: Micro;
}

export async function loadView(): Promise<View> {
  const data = await requireDataset();
  const ws = buildWorkspace(data);
  const sales = data.sales[0];
  if (!sales) throw new Error('No sales period in the dataset. Run "npm run seed".');

  const menu = analyseMenu(sales.lines, ws.ctx, data.restaurant);

  const opening = data.stockCounts.find((s) => s.date === sales.period.from);
  const closing = data.stockCounts.find((s) => s.date === sales.period.to);
  const variance = opening && closing
    ? analyseVariance(
        {
          sales: sales.lines,
          opening,
          closing,
          purchases: pricePointsInPeriod(ws, sales.period),
        },
        ws.ctx,
        ws.book,
      )
    : null;

  const varianceValue = variance?.totals.varianceValue ?? 0;

  return {
    ws,
    period: sales.period,
    menu,
    variance,
    moves: detectPriceMoves(ws.book, ws.ctx.ingredients, { asOf: ws.asOf }),
    spread: detectSupplierSpread(ws.book, ws.ctx.ingredients, ws.products, ws.suppliers, ws.asOf),
    actualFoodCostPercent: variance
      ? percentOf(menu.totals.foodCost + varianceValue, menu.totals.revenueNet)
      : menu.totals.foodCostPercent,
    varianceAnnual: varianceValue * 12,
  };
}
