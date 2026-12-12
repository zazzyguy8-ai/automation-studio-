import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadView } from '../../../lib/workspace.js';
import { Plain, Ratio, UnitPrice } from '../../../components/format.js';
import { costRecipe, explainProblem, type CostLine } from '../../../costing/rollup.js';
import {
  deriveAllergens, menuDeclaration, ALLERGEN_META,
  type AllergenContribution, type UnconfirmedRecipe,
} from '../../../domain/allergens.js';
import { netOfVat, priceForTargetCost, actionFor, CLASS_LABEL } from '../../../analysis/menu.js';
import { formatEur, percentOf } from '../../../domain/money.js';
import { formatQuantity } from '../../../domain/units.js';

export const dynamic = 'force-dynamic';

export default async function DishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await loadView();
  const recipe = v.ws.data.recipes.find((r) => r.id === id);
  if (!recipe) notFound();

  const r = v.ws.data.restaurant;
  const target = r.targetFoodCostRatio * 100;
  const contributions: AllergenContribution[] = [];
  const unconfirmed: UnconfirmedRecipe[] = [];
  const cost = costRecipe(recipe.id, v.ws.ctx, contributions, unconfirmed);
  const derived = deriveAllergens(contributions, unconfirmed);
  const declaration = menuDeclaration(derived, 'sk');
  const economics = v.menu.dishes.find((d) => d.recipeId === recipe.id);

  const vatRate = recipe.vatRate ?? r.defaultVatRate;
  const priceNet = recipe.menuPriceGross !== undefined ? netOfVat(recipe.menuPriceGross, vatRate) : null;
  const perPortion = cost.costPerYieldUnit;

  return (
    <div className="page">
      <div className="page-head">
        <h1>{recipe.name}</h1>
        <div className="meta">
          {recipe.kind === 'dish' ? 'Dish' : 'Prep'} &nbsp;·&nbsp; {recipe.id} &nbsp;·&nbsp;
          {' '}yields {formatQuantity(recipe.batchYield)} &nbsp;·&nbsp; prices as of {v.ws.asOf}
          {recipe.confirmedAt
            ? <> &nbsp;·&nbsp; <span className="tag good">confirmed</span></>
            : <> &nbsp;·&nbsp; <span className="tag bad">not confirmed</span></>}
        </div>
      </div>

      {recipe.menuPriceGross !== undefined && priceNet !== null && (
        <div className="headline">
          <div className="figure">
            <div className="label">Menu price</div>
            <div className="value sm"><Plain value={recipe.menuPriceGross} /></div>
            <div className="sub">incl. {(vatRate * 100).toFixed(0)}% VAT</div>
          </div>
          <div className="figure">
            <div className="label">Net of VAT</div>
            <div className="value sm"><Plain value={priceNet} /></div>
            <div className="sub">what the restaurant keeps</div>
          </div>
          <div className="figure">
            <div className="label">Food cost</div>
            <div className="value sm"><Plain value={perPortion} /></div>
            <div className="sub">
              <Ratio value={percentOf(perPortion, priceNet)} target={target} /> of net
            </div>
          </div>
          <div className="figure is-good">
            <div className="label">Contribution</div>
            <div className="value sm">{formatEur(priceNet - perPortion)}</div>
            <div className="sub">per portion</div>
          </div>
        </div>
      )}

      <h2>Where the cost is</h2>
      <div className="tree">
        <div className="tree-row" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-3)', fontWeight: 600 }}>
          <div>Component</div>
          <div className="qty">As used</div>
          <div className="cost">Cost</div>
          <div className="why">Basis</div>
        </div>
        <Lines lines={cost.lines} depth={0} />
        <div className="tree-row total">
          <div>{recipe.kind === 'dish' ? 'One portion' : `Batch of ${formatQuantity(recipe.batchYield)}`}</div>
          <div className="qty" />
          <div className="cost">{formatEur(cost.batchCost)}</div>
          <div className="why">
            {recipe.kind === 'prep' && (
              <span className="t-dim">{formatEur(cost.costPerYieldUnit)} per {recipe.batchYield.unit}</span>
            )}
          </div>
        </div>
      </div>

      <p className="note" style={{ marginTop: 10 }}>
        Quantities are as plated. Where an ingredient has a trim yield on file, the cost is charged on
        what must be <em>bought</em> to put that amount out — 200 g of chicken thigh at 68% yield means
        buying 294 g, and costing the plated weight instead is how a food cost comes out a third too low.
      </p>

      <h2>Allergens</h2>
      {declaration.ok ? (
        <>
          <div className="declaration">
            {declaration.numbers ? `${declaration.numbers}  —  ` : ''}{declaration.line}
            {declaration.mayContainLine && <><br />{declaration.mayContainLine}</>}
          </div>
          {derived.contains.length > 0 && (
            <table style={{ marginTop: 12 }}>
              <thead>
                <tr><th className="num">No.</th><th>Allergen</th><th>Comes from</th></tr>
              </thead>
              <tbody>
                {derived.contains.map((a) => (
                  <tr key={a}>
                    <td className="num">{ALLERGEN_META[a].number}</td>
                    <td className="name">{ALLERGEN_META[a].sk} <span className="t-dim t-small">{ALLERGEN_META[a].en}</span></td>
                    <td className="t-dim">{(derived.attribution[a] ?? []).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : (
        <>
          <div className="declaration withheld">DECLARATION WITHHELD</div>
          <p className="note" style={{ marginTop: 9 }}>{declaration.reason}</p>
          <ul className="plain">
            {declaration.blockedBy.map((b) => (
              <li key={b.id}>
                <strong>{b.name}</strong>
                {b.via.length > 0 && <span className="t-dim"> — reached via {b.via.join(' → ')}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="note t-small">
        Derived from the same recipe tree the costing above walks, so the two cannot disagree about
        what is in this dish. Operational tool under Regulation (EU) 1169/2011, not legal advice.
      </p>

      {economics && (
        <>
          <h2>How it sells</h2>
          <div className="panel">
            <div className="panel-head">
              <h3>{economics.quantitySold} portions, {economics.menuShare.toFixed(1)}% of covers</h3>
              <span className={`tag ${economics.classification}`}>{CLASS_LABEL[economics.classification]}</span>
            </div>
            <p className="note">{actionFor(economics, r, v.menu.averageContribution)}</p>
            <table style={{ marginTop: 10 }}>
              <tbody>
                <tr>
                  <td className="name">Contributed over the period</td>
                  <td className="num"><Plain value={economics.totalContribution} /></td>
                </tr>
                <tr>
                  <td className="name">Menu average per portion</td>
                  <td className="num t-dim">{formatEur(v.menu.averageContribution)}</td>
                </tr>
                <tr>
                  <td className="name">Price for a {target.toFixed(0)}% food cost</td>
                  <td className="num">
                    {formatEur(priceForTargetCost(economics.cost, r.targetFoodCostRatio, vatRate).suggestedGross)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}

      {cost.assumptions.length > 0 && (
        <>
          <h2>Assumptions</h2>
          <ul className="plain">
            {cost.assumptions.map((a, i) => (
              <li key={i} className="t-dim">
                <strong>{a.name}</strong>{' — '}
                {a.kind === 'no_yield_factor'
                  ? a.note
                  : `price is ${a.daysOld} days old, from ${a.asOf}`}
              </li>
            ))}
          </ul>
        </>
      )}

      {cost.problems.length > 0 && (
        <>
          <h2>Unresolved</h2>
          <div className="panel danger">
            <p className="note">
              {cost.resolved.count} of {cost.resolved.of} components are costed. The figures above are a
              subtotal, not a cost.
            </p>
            <ul className="plain">
              {cost.problems.map((p, i) => <li key={i} className="t-bad">{explainProblem(p)}</li>)}
            </ul>
          </div>
        </>
      )}

      <p className="note" style={{ marginTop: 26 }}>
        <Link href="/menu">← Back to the menu</Link>
      </p>
    </div>
  );
}

function Lines({ lines, depth }: { lines: readonly CostLine[]; depth: number }) {
  return (
    <>
      {lines.map((line, i) => (
        <div key={`${depth}-${i}`}>
          <div className={`tree-row depth-${depth}`}>
            <div>
              {line.ref.kind === 'recipe'
                ? <Link href={`/dishes/${line.ref.id}`}>{line.label}</Link>
                : line.label}
              {line.batch && (
                // Without this the indented rows below read as the dish's own
                // quantities: 500 g of butter inside a EUR 2.53 plate.
                <div className="t-dim t-small" style={{ marginTop: 1 }}>
                  batch below makes {formatQuantity(line.batch.yield)} for{' '}
                  {formatEur(line.batch.cost)} &nbsp;·&nbsp; this dish takes{' '}
                  {formatQuantity(line.asUsed)}
                </div>
              )}
            </div>
            <div className="qty">{formatQuantity(line.asUsed)}</div>
            <div className="cost">
              {line.effectivePerBaseUnit === undefined && line.cost === 0 && line.ref.kind === 'ingredient'
                ? <span className="t-bad">--</span>
                : formatEur(line.cost)}
            </div>
            <div className="why">
              {line.effectivePerBaseUnit !== undefined && (
                <><UnitPrice value={line.effectivePerBaseUnit} /> effective</>
              )}
              {line.asPurchased && line.yieldFactor < 1 && (
                <>
                  {' · buy '}{formatQuantity(line.asPurchased)}{' at '}
                  {(line.yieldFactor * 100).toFixed(0)}% yield
                </>
              )}
            </div>
          </div>
          {line.children && line.children.length > 0 && (
            <Lines lines={line.children} depth={depth + 1} />
          )}
        </div>
      ))}
    </>
  );
}
