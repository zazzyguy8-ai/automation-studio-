import Link from 'next/link';
import { loadView } from '../../lib/workspace.js';
import { costRecipe } from '../../costing/rollup.js';
import {
  deriveAllergens, menuDeclaration, ALLERGENS, ALLERGEN_META,
  type AllergenContribution, type UnconfirmedRecipe, type DerivedAllergens,
} from '../../domain/allergens.js';

export const dynamic = 'force-dynamic';

export default async function AllergensPage() {
  const v = await loadView();
  const dishes = v.ws.data.recipes.filter((r) => r.kind === 'dish');

  const derived = new Map<string, DerivedAllergens>();
  for (const dish of dishes) {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe(dish.id, v.ws.ctx, contributions, unconfirmed);
    derived.set(dish.id, deriveAllergens(contributions, unconfirmed));
  }

  const used = ALLERGENS.filter((a) =>
    [...derived.values()].some((d) => d.contains.includes(a) || d.mayContain.includes(a)),
  );
  const blocked = dishes.filter((d) => !derived.get(d.id)!.complete);

  // Which ingredient blocks which dishes: the work queue.
  const needed = new Map<string, { name: string; dishes: string[] }>();
  for (const dish of blocked) {
    for (const u of derived.get(dish.id)!.unreviewed) {
      const entry = needed.get(u.id) ?? { name: u.name, dishes: [] };
      entry.dishes.push(dish.name);
      needed.set(u.id, entry);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Allergens</h1>
        <div className="meta">
          Regulation (EU) 1169/2011, Annex II &nbsp;·&nbsp; numbers in the Annex II order, as printed
          on Slovak and Czech menus
        </div>
      </div>

      <div className="headline">
        <div className={`figure ${blocked.length > 0 ? 'is-bad' : 'is-good'}`}>
          <div className="label">Declarable</div>
          <div className="value">
            {dishes.length - blocked.length}
            <span className="sub" style={{ fontSize: 15 }}> / {dishes.length}</span>
          </div>
          <div className="sub">every ingredient reviewed</div>
        </div>
        <div className={`figure ${needed.size > 0 ? 'is-warn' : 'is-good'}`}>
          <div className="label">Ingredients to check</div>
          <div className="value">{needed.size}</div>
          <div className="sub">need a supplier specification</div>
        </div>
        <div className="figure">
          <div className="label">Allergens on this menu</div>
          <div className="value">{used.length}<span className="sub" style={{ fontSize: 15 }}> / 14</span></div>
          <div className="sub">of the Annex II list</div>
        </div>
      </div>

      <div className="note-block">
        Derived from the same recipe tree the costing walks, which is the point: an allergen folder
        maintained separately from the recipes drifts from the kitchen the week somebody changes a
        sauce. <strong>Silence is not absence.</strong> An ingredient nobody has checked against a
        supplier specification is unknown, never &ldquo;free from&rdquo;, and it withholds the whole
        dish&rsquo;s declaration. Operational tool, not legal advice.
      </div>

      <h2>The matrix</h2>
      <table className="matrix">
        <thead>
          <tr>
            <th>Dish</th>
            {used.map((a) => <th key={a} className="num">{ALLERGEN_META[a].number}</th>)}
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {dishes.map((dish) => {
            const d = derived.get(dish.id)!;
            return (
              <tr key={dish.id}>
                <td className="name"><Link href={`/dishes/${dish.id}`}>{dish.name}</Link></td>
                {used.map((a) => (
                  <td key={a} className="cell">
                    {d.contains.includes(a)
                      ? <span className="yes">&#10005;</span>
                      : d.mayContain.includes(a)
                        ? <span className="trace">t</span>
                        : d.complete
                          ? <span className="no">&middot;</span>
                          : <span className="unknown">?</span>}
                  </td>
                ))}
                <td>
                  {d.complete
                    ? <span className="tag good">declarable</span>
                    : <span className="tag bad">withheld</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="note t-small" style={{ marginTop: 8 }}>
        <span className="t-bad">&#10005;</span> contains &nbsp;
        <span className="t-warn">t</span> supplier declares possible traces &nbsp;
        <span className="t-dim">&middot;</span> absent, on a complete review &nbsp;
        <span className="t-dim">?</span> not established
      </p>

      <h2>Key</h2>
      <table>
        <thead><tr><th className="num">No.</th><th>Slovak</th><th>English</th></tr></thead>
        <tbody>
          {used.map((a) => (
            <tr key={a}>
              <td className="num">{ALLERGEN_META[a].number}</td>
              <td className="name">{ALLERGEN_META[a].sk}</td>
              <td className="t-dim">{ALLERGEN_META[a].en}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {needed.size > 0 && (
        <>
          <h2>To publish a complete menu, check these</h2>
          <div className="panel danger">
            <p className="note">
              Each needs a supplier specification confirming which of the fourteen it carries. These
              are usually the ingredients nobody thinks of as allergen-bearing — a stock cube carries
              celery and wheat more often than not.
            </p>
            <table>
              <thead><tr><th>Ingredient</th><th className="num">Blocks</th><th>Dishes</th></tr></thead>
              <tbody>
                {[...needed.entries()].map(([id, entry]) => (
                  <tr key={id}>
                    <td className="name">{entry.name}</td>
                    <td className="num">{entry.dishes.length}</td>
                    <td className="t-dim t-small">{entry.dishes.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>Menu text</h2>
      {dishes.map((dish) => {
        const d = derived.get(dish.id)!;
        const declaration = menuDeclaration(d, 'sk');
        return (
          <div className="panel" key={dish.id}>
            <div className="panel-head">
              <h3>{dish.name}</h3>
              {declaration.ok && declaration.numbers && (
                <span className="tag">{declaration.numbers}</span>
              )}
            </div>
            {declaration.ok ? (
              <div className="declaration">
                {declaration.line}
                {declaration.mayContainLine && <><br />{declaration.mayContainLine}</>}
              </div>
            ) : (
              <>
                <div className="declaration withheld">DECLARATION WITHHELD</div>
                <p className="note t-small" style={{ marginTop: 7 }}>{declaration.reason}</p>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
