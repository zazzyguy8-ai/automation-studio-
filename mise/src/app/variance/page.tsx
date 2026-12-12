import { loadView } from '../../lib/workspace.js';
import { Money, Plain, Percent, Ratio } from '../../components/format.js';
import { readVariance } from '../../analysis/variance.js';
import { formatEur } from '../../domain/money.js';
import { formatQuantity } from '../../domain/units.js';

export const dynamic = 'force-dynamic';

export default async function VariancePage() {
  const v = await loadView();
  const r = v.ws.data.restaurant;
  const target = r.targetFoodCostRatio * 100;

  if (!v.variance) {
    return (
      <div className="page">
        <div className="page-head"><h1>Usage variance</h1></div>
        <p className="empty">
          This needs a stocktake at the start and the end of the period. Without both, actual usage is
          a guess, and a variance report built on a guess sends a chef looking for a leak that turns
          out to be an uncounted shelf.
        </p>
      </div>
    );
  }

  const report = v.variance;
  const material = report.items.filter((i) => Math.abs(i.varianceValue) >= 1_000_000);
  const trivialButLarge = [...report.items]
    .filter((i) => (i.variancePercent ?? 0) > 25 && Math.abs(i.varianceValue) < 20_000_000)
    .sort((a, b) => (b.variancePercent ?? 0) - (a.variancePercent ?? 0))
    .slice(0, 3);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Usage variance</h1>
        <div className="meta">
          {v.period.from} to {v.period.to} &nbsp;·&nbsp; stock counted on both dates
        </div>
      </div>

      <div className="note-block">
        <strong>theoretical</strong> — what the recipes say the dishes sold should have consumed.{' '}
        <strong>actual</strong> — opening stock plus purchases less closing stock. The difference is
        food that left the building without being sold: over-portioning, trim worse than the yield on
        file, spoilage, unrecorded staff meals, breakage, or theft. This does not claim to know which.
      </div>

      <div className="headline">
        <div className="figure">
          <div className="label">Should have used</div>
          <div className="value sm"><Plain value={report.totals.theoreticalValue} /></div>
          <div className="sub">at purchase prices</div>
        </div>
        <div className="figure">
          <div className="label">Actually used</div>
          <div className="value sm"><Plain value={report.totals.actualValue} /></div>
          <div className="sub">from the stock movement</div>
        </div>
        <div className={`figure ${report.totals.varianceValue > 0 ? 'is-bad' : 'is-good'}`}>
          <div className="label">Difference</div>
          <div className="value sm">{formatEur(report.totals.varianceValue)}</div>
          <div className="sub"><Percent value={report.totals.variancePercent} signed /></div>
        </div>
        <div className={`figure ${report.totals.varianceValue > 0 ? 'is-bad' : 'is-good'}`}>
          <div className="label">Annualised</div>
          <div className="value sm">{formatEur(v.varianceAnnual)}</div>
          <div className="sub">at this month&rsquo;s rate</div>
        </div>
      </div>

      <div className="panel">
        <h3>What it does to food cost</h3>
        <table>
          <tbody>
            <tr>
              <td className="name">On recipe</td>
              <td className="num"><Ratio value={v.menu.totals.foodCostPercent} target={target} /></td>
              <td className="t-dim">what the menu is priced to deliver</td>
            </tr>
            <tr>
              <td className="name">On stock</td>
              <td className="num"><Ratio value={v.actualFoodCostPercent} target={target} /></td>
              <td className="t-dim">what the kitchen delivered</td>
            </tr>
            <tr>
              <td className="name t-dim">Target</td>
              <td className="num t-dim">{target.toFixed(0)}%</td>
              <td className="t-dim">set on the restaurant</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Worst by money</h2>
      <table>
        <thead>
          <tr>
            <th>Ingredient</th>
            <th className="num">Opening</th>
            <th className="num">Bought</th>
            <th className="num">Closing</th>
            <th className="num">Should use</th>
            <th className="num">Did use</th>
            <th className="num">%</th>
            <th className="num">Cost</th>
          </tr>
        </thead>
        <tbody>
          {material.map((i) => (
            <tr key={i.ingredientId}>
              <td className="name">{i.name}</td>
              <td className="num t-dim">{formatQuantity({ value: i.openingQty, unit: i.unit })}</td>
              <td className="num t-dim">{formatQuantity({ value: i.purchasedQty, unit: i.unit })}</td>
              <td className="num t-dim">{formatQuantity({ value: i.closingQty, unit: i.unit })}</td>
              <td className="num">{formatQuantity({ value: i.theoreticalQty, unit: i.unit })}</td>
              <td className="num">{formatQuantity({ value: i.actualQty, unit: i.unit })}</td>
              <td className="num"><Percent value={i.variancePercent} signed /></td>
              <td className="num"><Money value={i.varianceValue} signed /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note" style={{ marginTop: 8 }}>
        Variances worth a euro or more, ranked by money. Expressed in euros rather than kilograms on
        purpose: &ldquo;14 kg more chicken than the recipes say&rdquo; gets a shrug.
      </p>

      <h2>What to check, in order</h2>
      {material.slice(0, 6).map((i) => (
        <div className="panel attention" key={i.ingredientId}>
          <div className="panel-head">
            <h3>{i.name}</h3>
            <span className="tag bad">{formatEur(i.varianceValue)}</span>
          </div>
          <p className="note">{readVariance(i)}</p>
        </div>
      ))}

      {trivialButLarge.length > 0 && (
        <>
          <h2>Large percentages not worth your morning</h2>
          <div className="panel">
            <table>
              <thead>
                <tr><th>Ingredient</th><th className="num">Over</th><th className="num">Worth</th></tr>
              </thead>
              <tbody>
                {trivialButLarge.map((i) => (
                  <tr key={i.ingredientId}>
                    <td className="name t-dim">{i.name}</td>
                    <td className="num t-dim"><Percent value={i.variancePercent} digits={0} signed /></td>
                    <td className="num t-dim">{formatEur(i.varianceValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note" style={{ marginTop: 8 }}>
              A percentage-ranked report would put these at the top and send a chef to count the spice
              rack. That is why the ranking above is by money.
            </p>
          </div>
        </>
      )}

      {report.incomplete.length > 0 && (
        <>
          <h2>Not counted</h2>
          <div className="panel attention">
            <p className="note">
              {report.incomplete.length} ingredients are excluded from every figure above, because
              without both stock counts there is no actual usage to measure.
            </p>
            <table>
              <thead><tr><th>Ingredient</th><th>Why</th></tr></thead>
              <tbody>
                {report.incomplete.map((i) => (
                  <tr key={i.ingredientId}>
                    <td className="name">{i.name}</td>
                    <td className="t-dim">{i.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
