import { loadView } from '../../../lib/workspace.js';
import { costRecipe, explainProblem, type CostLine } from '../../../costing/rollup.js';
import { formatEur, percentOf } from '../../../domain/money.js';
import { formatQuantity } from '../../../domain/units.js';

export const dynamic = 'force-dynamic';

/**
 * Costing sheets, one dish per block, for the folder in the office.
 *
 * Shows as-used and as-purchased side by side, because the gap between them is
 * the yield and that is the number people argue about. A dish that could not
 * be fully costed says so on its own sheet rather than printing a total that
 * looks complete.
 */
function Rows({ lines, depth }: { lines: readonly CostLine[]; depth: number }) {
  return (
    <>
      {lines.map((line, i) => (
        <>
          <tr key={`${depth}-${i}`} className={depth > 0 ? 'nested' : undefined}>
            <td style={{ paddingLeft: 4 + depth * 14 }}>
              {line.label}
              {line.batch && (
                <span className="en"> — batch {formatQuantity(line.batch.yield)}</span>
              )}
            </td>
            <td className="n">{formatQuantity(line.asUsed)}</td>
            <td className="n">{line.asPurchased ? formatQuantity(line.asPurchased) : ''}</td>
            <td className="n">{formatEur(line.cost)}</td>
          </tr>
          {line.children && line.children.length > 0 && (
            <Rows lines={line.children} depth={depth + 1} />
          )}
        </>
      ))}
    </>
  );
}

export default async function PrintDishesPage() {
  const v = await loadView();
  const dishes = v.ws.data.recipes.filter((r) => r.kind === 'dish');
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="sheet">
      <header className="sheet-head">
        <div>
          <h1>{v.ws.data.restaurant.name}</h1>
          <div className="sheet-sub">Kalkulácie jedál &middot; Dish costings</div>
        </div>
        <div className="sheet-meta">
          <div>Ceny k / prices as of: <strong>{v.ws.asOf}</strong></div>
          <div>Vytlačené / printed: {today}</div>
        </div>
      </header>

      {dishes.map((dish) => {
        const cost = costRecipe(dish.id, v.ws.ctx);
        const vatRate = dish.vatRate ?? v.ws.data.restaurant.defaultVatRate;
        const gross = dish.menuPriceGross;
        const net = gross === undefined ? undefined : Math.round(gross / (1 + vatRate));
        const fc = net === undefined ? null : percentOf(cost.batchCost, net);

        return (
          <section className="costing" key={dish.id}>
            <div className="costing-head">
              <h2>{dish.name}</h2>
              <div className="costing-figures">
                {gross !== undefined && <span>menu {formatEur(gross)}</span>}
                {net !== undefined && <span>net {formatEur(net)}</span>}
                <span><strong>cost {formatEur(cost.batchCost)}</strong></span>
                {fc !== null && <span>{fc.toFixed(1)}%</span>}
              </div>
            </div>

            <table className="sheet-table costing-table">
              <thead>
                <tr>
                  <th>Zložka / Component</th>
                  <th className="n">Na tanier</th>
                  <th className="n">Nakúpiť</th>
                  <th className="n">Náklad</th>
                </tr>
              </thead>
              <tbody>
                <Rows lines={cost.lines} depth={0} />
                <tr className="total">
                  <td colSpan={3}>Spolu na porciu / per portion</td>
                  <td className="n">{formatEur(cost.batchCost)}</td>
                </tr>
              </tbody>
            </table>

            {cost.problems.length > 0 && (
              <p className="costing-warn">
                Neúplná kalkulácia / incomplete:{' '}
                {cost.problems.map((p) => explainProblem(p)).join('; ')}
              </p>
            )}
            {cost.assumptions.length > 0 && (() => {
              // One sentence per ingredient makes a paragraph nobody reads.
              // Grouped, the same information is one line a chef can scan.
              const noYield = cost.assumptions
                .filter((a) => a.kind === 'no_yield_factor')
                .map((a) => a.name);
              const stale = cost.assumptions.filter((a) => a.kind === 'stale_price');
              return (
                <div className="costing-note">
                  {noYield.length > 0 && (
                    <div>
                      Bez stanoveného výťažku, účtované ako nakúpené
                      <span className="en"> / no trim yield established, costed as bought</span>:{' '}
                      {noYield.join(', ')}.
                    </div>
                  )}
                  {stale.map((a) => (
                    <div key={a.ingredientId}>
                      {a.name}: cena stará {a.daysOld} dní ({a.asOf})
                      <span className="en"> / price is {a.daysOld} days old</span>.
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>
        );
      })}

      <footer className="sheet-foot">
        Množstvá sú ako na tanieri; náklad sa účtuje z nakúpeného množstva po stratách orezom.
        <span className="en">
          {' '}Quantities are as plated; cost is charged on what must be bought after trim loss.
        </span>
      </footer>
    </div>
  );
}
