import Link from 'next/link';
import { loadView } from '../../lib/workspace.js';
import { Plain, Ratio } from '../../components/format.js';
import { CLASS_LABEL, CLASS_MEANING, actionFor, priceForTargetCost } from '../../analysis/menu.js';
import { formatEur } from '../../domain/money.js';

export const dynamic = 'force-dynamic';

export default async function MenuPage() {
  const v = await loadView();
  const r = v.ws.data.restaurant;
  const target = r.targetFoodCostRatio * 100;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Menu margin</h1>
        <div className="meta">
          {v.period.from} to {v.period.to} &nbsp;·&nbsp; costed at prices as of {v.ws.asOf}
        </div>
      </div>

      <h2>Every dish, by what it contributed</h2>
      <table>
        <thead>
          <tr>
            <th>Dish</th>
            <th className="num">Sold</th>
            <th className="num">Share</th>
            <th className="num">Price</th>
            <th className="num">Net</th>
            <th className="num">Cost</th>
            <th className="num">FC%</th>
            <th className="num">Margin</th>
            <th className="num">Total</th>
            <th>Class</th>
          </tr>
        </thead>
        <tbody>
          {v.menu.dishes.map((d) => (
            <tr key={d.recipeId}>
              <td className="name">
                <Link href={`/dishes/${d.recipeId}`}>{d.name}</Link>
                {!d.costComplete && <> <span className="tag bad">part costed</span></>}
              </td>
              <td className="num">{d.quantitySold}</td>
              <td className="num t-dim">{d.menuShare.toFixed(1)}%</td>
              <td className="num"><Plain value={d.priceGross} /></td>
              <td className="num t-dim"><Plain value={d.priceNet} /></td>
              <td className="num"><Plain value={d.cost} /></td>
              <td className="num"><Ratio value={d.foodCostPercent} target={target} /></td>
              <td className="num"><Plain value={d.contribution} /></td>
              <td className="num"><Plain value={d.totalContribution} /></td>
              <td><span className={`tag ${d.classification}`}>{CLASS_LABEL[d.classification]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="note-block">
        Classified against an average contribution of{' '}
        <strong>{formatEur(v.menu.averageContribution)}</strong> a portion and a popularity line of{' '}
        <strong>{v.menu.popularityThreshold.toFixed(1)}%</strong> of portions, which is 70% of an even
        share. Food cost is measured against the <em>net</em> price: comparing cost to the price a
        guest pays would understate it by the whole VAT rate.
        <div style={{ marginTop: 9 }}>
          {(['star', 'plowhorse', 'puzzle', 'dog'] as const).map((k) => (
            <div key={k} style={{ marginBottom: 2 }}>
              <span className={`tag ${k}`}>{CLASS_LABEL[k]}</span>{' '}
              <span className="t-dim t-small">{CLASS_MEANING[k]}</span>
            </div>
          ))}
        </div>
      </div>

      <h2>What to do about each</h2>
      {v.menu.dishes.map((d) => {
        const t = priceForTargetCost(d.cost, r.targetFoodCostRatio, d.vatRate);
        const tone = d.classification === 'star' ? 'ok' : d.classification === 'dog' ? 'danger' : 'attention';
        return (
          <div className={`panel ${tone}`} key={d.recipeId}>
            <div className="panel-head">
              <h3><Link href={`/dishes/${d.recipeId}`}>{d.name}</Link></h3>
              <span className={`tag ${d.classification}`}>{CLASS_LABEL[d.classification]}</span>
            </div>
            <p className="note">{actionFor(d, r, v.menu.averageContribution)}</p>
            {d.foodCostPercent !== null && d.foodCostPercent > target && (
              <p className="note t-small">
                At a {target.toFixed(0)}% target this dish would be priced at{' '}
                <strong>{formatEur(t.suggestedGross)}</strong> rather than {formatEur(d.priceGross)}.
              </p>
            )}
          </div>
        );
      })}

      {v.menu.excluded.length > 0 && (
        <>
          <h2>Excluded</h2>
          <table>
            <thead><tr><th>Item</th><th>Why</th></tr></thead>
            <tbody>
              {v.menu.excluded.map((e) => (
                <tr key={e.recipeId}>
                  <td className="name">{e.name}</td>
                  <td className="t-dim">{e.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
