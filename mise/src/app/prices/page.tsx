import Link from 'next/link';
import { loadView } from '../../lib/workspace.js';
import { Money, Percent, UnitPrice } from '../../components/format.js';
import { perIngredientUnit } from '../../costing/price.js';
import { explodeUsage } from '../../costing/usage.js';
import { formatEur, scale } from '../../domain/money.js';

export const dynamic = 'force-dynamic';

export default async function PricesPage() {
  const v = await loadView();
  const rises = v.moves.filter((m) => m.direction === 'up');
  const falls = v.moves.filter((m) => m.direction === 'down').reverse();
  const net = v.moves.reduce((a, m) => a + m.annualExposure, 0);
  const sales = v.ws.data.sales[0];

  // Which dishes carry each rise, and what it costs per portion. This is the
  // join that turns a purchasing report into a menu decision.
  const impact = rises.slice(0, 5).map((move) => {
    const ingredient = v.ws.ctx.ingredients.get(move.ingredientId);
    const risePerRecipeUnit = ingredient
      ? perIngredientUnit(
          { perBaseUnit: move.currentPerBaseUnit - move.baselinePerBaseUnit, baseUnit: move.baseUnit },
          ingredient,
        )
      : null;

    const dishes = v.ws.data.recipes
      .filter((r) => r.kind === 'dish')
      .map((dish) => {
        const usage = explodeUsage([{ recipeId: dish.id, quantity: 1, grossRevenue: 0 }], v.ws.ctx);
        const perPortion = usage.usage.get(move.ingredientId) ?? 0;
        if (perPortion <= 0 || risePerRecipeUnit === null) return null;
        const sold = sales?.lines.find((l) => l.recipeId === dish.id)?.quantity ?? 0;
        const delta = scale(risePerRecipeUnit, perPortion);
        return { id: dish.id, name: dish.name, delta, sold, monthly: scale(delta, sold) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.monthly - a.monthly);

    return { move, dishes };
  }).filter((x) => x.dishes.length > 0);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Price watch</h1>
        <div className="meta">
          as of {v.ws.asOf} &nbsp;·&nbsp; 120-day window &nbsp;·&nbsp;
          {' '}{v.ws.data.invoices.length} invoices read
        </div>
      </div>

      <div className="headline">
        <div className={`figure ${net > 0 ? 'is-bad' : 'is-good'}`}>
          <div className="label">Net effect, annualised</div>
          <div className="value sm">{formatEur(net)}</div>
          <div className="sub">every move below, at current volume</div>
        </div>
        <div className="figure">
          <div className="label">Going up</div>
          <div className="value">{rises.length}</div>
          <div className="sub">{formatEur(rises.reduce((a, m) => a + m.annualExposure, 0))} a year</div>
        </div>
        <div className="figure">
          <div className="label">Coming down</div>
          <div className="value">{falls.length}</div>
          <div className="sub">{formatEur(Math.abs(falls.reduce((a, m) => a + m.annualExposure, 0)))} a year</div>
        </div>
      </div>

      <div className="note-block">
        Ranked by what each move costs over a year at the volume actually purchased, never by
        percentage. A 30% rise on something ordered twice a year is noise; 6% on the main protein is
        the rent. The baseline is the <em>median</em> of the earlier window rather than its first
        price, so seasonal produce bouncing around a stable mean raises nothing.
      </div>

      {rises.length > 0 && (
        <>
          <h2>Going up</h2>
          <table>
            <thead>
              <tr>
                <th>Ingredient</th>
                <th className="num">Was</th>
                <th className="num">Now</th>
                <th className="num">Change</th>
                <th className="num">Per year</th>
                <th className="num">Volume/year</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {rises.map((m) => (
                <tr key={m.ingredientId}>
                  <td className="name">{m.ingredientName}</td>
                  <td className="num t-dim"><UnitPrice value={m.baselinePerBaseUnit} /></td>
                  <td className="num"><UnitPrice value={m.currentPerBaseUnit} /></td>
                  <td className="num t-bad"><Percent value={m.changePercent} signed /></td>
                  <td className="num"><Money value={m.annualExposure} /></td>
                  <td className="num t-dim">
                    {Math.round(m.annualVolume).toLocaleString('en-GB')} {m.baseUnit}
                  </td>
                  <td className="t-dim t-small">{m.observations} invoices since {m.firstSeen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {falls.length > 0 && (
        <>
          <h2>Coming down</h2>
          <table>
            <thead>
              <tr>
                <th>Ingredient</th>
                <th className="num">Was</th>
                <th className="num">Now</th>
                <th className="num">Change</th>
                <th className="num">Per year</th>
              </tr>
            </thead>
            <tbody>
              {falls.map((m) => (
                <tr key={m.ingredientId}>
                  <td className="name">{m.ingredientName}</td>
                  <td className="num t-dim"><UnitPrice value={m.baselinePerBaseUnit} /></td>
                  <td className="num"><UnitPrice value={m.currentPerBaseUnit} /></td>
                  <td className="num t-good"><Percent value={m.changePercent} signed /></td>
                  <td className="num t-good">{formatEur(Math.abs(m.annualExposure))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {impact.length > 0 && (
        <>
          <h2>Which dishes carry the rises</h2>
          {impact.map(({ move, dishes }) => (
            <div className="panel attention" key={move.ingredientId}>
              <div className="panel-head">
                <h3>{move.ingredientName}</h3>
                <span className="tag bad">
                  <Percent value={move.changePercent} signed /> · {formatEur(move.annualExposure)}/yr
                </span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Dish</th>
                    <th className="num">Added cost per portion</th>
                    <th className="num">Sold</th>
                    <th className="num">This month</th>
                  </tr>
                </thead>
                <tbody>
                  {dishes.map((d) => (
                    <tr key={d.id}>
                      <td className="name"><Link href={`/dishes/${d.id}`}>{d.name}</Link></td>
                      <td className="num t-bad">+{formatEur(d.delta)}</td>
                      <td className="num t-dim">{d.sold}</td>
                      <td className="num"><Money value={d.monthly} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}

      {v.spread.length > 0 && (
        <>
          <h2>Bought from more than one supplier, at more than one price</h2>
          {v.spread.map((s) => (
            <div className="panel attention" key={s.ingredientId}>
              <div className="panel-head">
                <h3>{s.ingredientName}</h3>
                <span className="tag warn">{s.spreadPercent.toFixed(1)}% apart</span>
              </div>
              <table>
                <thead>
                  <tr><th>Supplier</th><th className="num">Price per {s.baseUnit}</th><th>Last seen</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="name t-good">{s.cheapest.supplierName}</td>
                    <td className="num t-good"><UnitPrice value={s.cheapest.perBaseUnit} /></td>
                    <td className="t-dim">{s.cheapest.asOf}</td>
                  </tr>
                  <tr>
                    <td className="name t-bad">{s.dearest.supplierName}</td>
                    <td className="num t-bad"><UnitPrice value={s.dearest.perBaseUnit} /></td>
                    <td className="t-dim">{s.dearest.asOf}</td>
                  </tr>
                </tbody>
              </table>
              <p className="note" style={{ marginTop: 9 }}>
                Buying everything from {s.cheapest.supplierName} would save about{' '}
                <strong>{formatEur(s.annualSaving)}</strong> a year — if delivery days, minimum orders
                and quality are genuinely equivalent. This is a question, not an instruction.
              </p>
            </div>
          ))}
        </>
      )}

      {v.moves.length === 0 && (
        <p className="empty">Nothing moved far enough, or on enough volume, to be worth reporting.</p>
      )}
    </div>
  );
}
