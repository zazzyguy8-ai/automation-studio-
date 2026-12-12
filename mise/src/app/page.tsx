import Link from 'next/link';
import { loadView } from '../lib/workspace.js';
import { Money, Plain, Percent, Ratio } from '../components/format.js';
import { CLASS_LABEL } from '../analysis/menu.js';
import { formatEur } from '../domain/money.js';
import { formatQuantity } from '../domain/units.js';
import { costRecipe } from '../costing/rollup.js';
import { deriveAllergens, type AllergenContribution, type UnconfirmedRecipe } from '../domain/allergens.js';

export const dynamic = 'force-dynamic';

export default async function Overview() {
  const v = await loadView();
  const r = v.ws.data.restaurant;
  const target = r.targetFoodCostRatio * 100;
  const theoretical = v.menu.totals.foodCostPercent;
  const actual = v.actualFoodCostPercent;

  // How many dishes cannot be declared, for the compliance line.
  const dishes = v.ws.data.recipes.filter((x) => x.kind === 'dish');
  let blocked = 0;
  for (const dish of dishes) {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe(dish.id, v.ws.ctx, contributions, unconfirmed);
    if (!deriveAllergens(contributions, unconfirmed).complete) blocked++;
  }

  const worstVariance = v.variance?.items.slice(0, 5) ?? [];
  const worstMoves = v.moves.filter((m) => m.direction === 'up').slice(0, 5);
  const plowhorses = v.menu.dishes.filter((d) => d.classification === 'plowhorse');

  return (
    <div className="page">
      <div className="page-head">
        <h1>{r.name}</h1>
        <div className="meta">
          {v.period.from} to {v.period.to} &nbsp;·&nbsp; prices as of {v.ws.asOf} &nbsp;·&nbsp;
          {' '}target food cost {target.toFixed(0)}%
        </div>
      </div>

      <h2>The month</h2>
      <div className="headline">
        <div className="figure">
          <div className="label">Net revenue</div>
          <div className="value sm"><Plain value={v.menu.totals.revenueNet} /></div>
          <div className="sub">{v.menu.totals.portions.toLocaleString('en-GB')} portions</div>
        </div>
        <div className="figure">
          <div className="label">Food cost, on recipe</div>
          <div className="value sm"><Plain value={v.menu.totals.foodCost} /></div>
          <div className="sub">
            <Ratio value={theoretical} target={target} /> of net revenue
          </div>
        </div>
        <div className={`figure ${actual !== null && actual > target ? 'is-bad' : 'is-good'}`}>
          <div className="label">Food cost, on stock</div>
          <div className="value sm">
            {actual === null ? '--' : `${actual.toFixed(1)}%`}
          </div>
          <div className="sub">what the shelves say was used</div>
        </div>
        <div className="figure">
          <div className="label">Contribution</div>
          <div className="value sm"><Plain value={v.menu.totals.contribution} /></div>
          <div className="sub">before labour and overhead</div>
        </div>
      </div>

      {v.variance && v.variance.totals.varianceValue > 0 && (
        <div className="panel danger">
          <div className="panel-head">
            <h3>The gap a P&amp;L cannot show you</h3>
            <span className="tag bad">{formatEur(v.variance.totals.varianceValue)} this month</span>
          </div>
          <p className="note">
            The menu is priced correctly: on recipe, food cost is{' '}
            <Ratio value={theoretical} target={target} /> against a {target.toFixed(0)}% target. But the
            stocktakes say{' '}
            <strong>{formatEur(v.variance.totals.varianceValue)}</strong> of food left the building
            without being sold — <Percent value={v.variance.totals.variancePercent} signed /> more than
            the recipes account for. Annualised, that is{' '}
            <strong>{formatEur(v.varianceAnnual)}</strong>.
          </p>
          <p className="note">
            A monthly P&amp;L reports one blended food-cost percentage and cannot separate these two
            numbers, which is why this gap usually goes unexamined for years.{' '}
            <Link href="/variance">See where it went →</Link>
          </p>
        </div>
      )}

      <h2>What to do this week</h2>

      {worstVariance.length > 0 && (
        <div className="panel attention">
          <div className="panel-head">
            <h3>Walk the kitchen with this list</h3>
            <Link href="/variance" className="t-small">Full report →</Link>
          </div>
          <table>
            <thead>
              <tr>
                <th>Ingredient</th>
                <th className="num">Should use</th>
                <th className="num">Did use</th>
                <th className="num">Over</th>
                <th className="num">Cost</th>
              </tr>
            </thead>
            <tbody>
              {worstVariance.map((i) => (
                <tr key={i.ingredientId}>
                  <td className="name">{i.name}</td>
                  <td className="num t-dim">{formatQuantity({ value: i.theoreticalQty, unit: i.unit })}</td>
                  <td className="num">{formatQuantity({ value: i.actualQty, unit: i.unit })}</td>
                  <td className="num"><Percent value={i.variancePercent} signed /></td>
                  <td className="num"><Money value={i.varianceValue} signed /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {worstMoves.length > 0 && (
        <div className="panel attention">
          <div className="panel-head">
            <h3>Supplier prices moving against you</h3>
            <Link href="/prices" className="t-small">Full report →</Link>
          </div>
          <table>
            <thead>
              <tr>
                <th>Ingredient</th>
                <th className="num">Change</th>
                <th className="num">Cost per year</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {worstMoves.map((m) => (
                <tr key={m.ingredientId}>
                  <td className="name">{m.ingredientName}</td>
                  <td className="num t-bad"><Percent value={m.changePercent} signed /></td>
                  <td className="num"><Money value={m.annualExposure} /></td>
                  <td className="t-dim t-small">
                    {m.observations} invoices, {m.firstSeen} to {m.lastSeen}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note" style={{ marginTop: 10 }}>
            Ranked by what each costs over a year at the volume actually bought, not by percentage. A
            30% rise on something ordered twice a year is noise; 6% on the main protein is the rent.
          </p>
        </div>
      )}

      {plowhorses.length > 0 && (
        <div className="panel attention">
          <div className="panel-head">
            <h3>Dishes that sell well and earn badly</h3>
            <Link href="/menu" className="t-small">Full menu →</Link>
          </div>
          <table>
            <thead>
              <tr>
                <th>Dish</th>
                <th className="num">Sold</th>
                <th className="num">Food cost</th>
                <th className="num">Margin</th>
                <th className="num">Below average</th>
              </tr>
            </thead>
            <tbody>
              {plowhorses.map((d) => (
                <tr key={d.recipeId}>
                  <td className="name"><Link href={`/dishes/${d.recipeId}`}>{d.name}</Link></td>
                  <td className="num">{d.quantitySold}</td>
                  <td className="num"><Ratio value={d.foodCostPercent} target={target} /></td>
                  <td className="num"><Plain value={d.contribution} /></td>
                  <td className="num t-bad">
                    {formatEur((v.menu.averageContribution - d.contribution) * d.quantitySold)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Data integrity</h2>
      <div className="headline">
        <div className={`figure ${v.ws.gaps.length > 0 ? 'is-warn' : 'is-good'}`}>
          <div className="label">Invoice lines unresolved</div>
          <div className="value">{v.ws.gaps.length}</div>
          <div className="sub">
            {v.ws.gaps.length > 0 ? <Link href="/inbox">needs a person →</Link> : 'all lines priced'}
          </div>
        </div>
        <div className={`figure ${blocked > 0 ? 'is-warn' : 'is-good'}`}>
          <div className="label">Dishes not declarable</div>
          <div className="value">{blocked}<span className="sub" style={{ fontSize: 15 }}> / {dishes.length}</span></div>
          <div className="sub">
            {blocked > 0 ? <Link href="/allergens">unverified ingredients →</Link> : 'all dishes declarable'}
          </div>
        </div>
        <div className={`figure ${v.menu.dishes.every((d) => d.costComplete) ? 'is-good' : 'is-warn'}`}>
          <div className="label">Dishes fully costed</div>
          <div className="value">
            {v.menu.dishes.filter((d) => d.costComplete).length}
            <span className="sub" style={{ fontSize: 15 }}> / {v.menu.dishes.length}</span>
          </div>
          <div className="sub">every component has a price</div>
        </div>
      </div>

      <div className="note-block">
        Every figure here derives from supplier invoices and the recipes, and nothing is asserted
        without one. Where a component has no price or a pack size could not be read, the dish is
        marked incompletely costed rather than quietly understated.
      </div>
    </div>
  );
}
