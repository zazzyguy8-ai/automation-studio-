import { loadView } from '../../lib/workspace.js';
import { costRecipe } from '../../costing/rollup.js';
import {
  deriveAllergens, type AllergenContribution, type UnconfirmedRecipe,
} from '../../domain/allergens.js';

export const dynamic = 'force-dynamic';

const NEEDS_LABEL: Record<string, string> = {
  product: 'This line refers to a product that is not in the catalogue.',
  ingredient_link: 'Which ingredient is this? Until it is linked, it has no price history.',
  weight: 'What is in this pack? The price cannot be divided without knowing.',
  unit: 'What unit is this? A bare number is refused rather than assumed.',
  review: 'Something about this line needs a second look.',
};

export default async function InboxPage() {
  const v = await loadView();

  const byNeed = new Map<string, typeof v.ws.gaps>();
  for (const gap of v.ws.gaps) {
    byNeed.set(gap.needs, [...(byNeed.get(gap.needs) ?? []), gap]);
  }

  const dishes = v.ws.data.recipes.filter((r) => r.kind === 'dish');
  const unreviewed = new Map<string, { name: string; dishes: string[] }>();
  for (const dish of dishes) {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe(dish.id, v.ws.ctx, contributions, unconfirmed);
    for (const u of deriveAllergens(contributions, unconfirmed).unreviewed) {
      const entry = unreviewed.get(u.id) ?? { name: u.name, dishes: [] };
      entry.dishes.push(dish.name);
      unreviewed.set(u.id, entry);
    }
  }

  const unconfirmedRecipes = v.ws.data.recipes.filter((r) => !r.confirmedAt);
  const noYield = v.ws.data.ingredients.filter(
    (i) => i.yieldFactor === undefined && ['meat', 'fish', 'produce'].includes(i.category),
  );

  const total = v.ws.gaps.length + unreviewed.size + unconfirmedRecipes.length;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Needs a person</h1>
        <div className="meta">
          {total} blocking {total === 1 ? 'decision' : 'decisions'} nobody but a human can make
          {noYield.length > 0 && (
            <> &nbsp;·&nbsp; {noYield.length} trim yields worth establishing, which block nothing</>
          )}
        </div>
      </div>

      <div className="note-block">
        Everything in this system either has an answer or asks for one. Nothing is estimated into
        existence: a pack size that cannot be read does not become a guess, an unlinked product does
        not get matched on a hunch, and an unchecked ingredient does not become allergen-free. The
        cost of each of those mistakes is a figure that is wrong in a way nobody can see.
      </div>

      {v.ws.gaps.length > 0 && (
        <>
          <h2>Invoice lines that produced no price</h2>
          {[...byNeed.entries()].map(([need, gaps]) => (
            <div className="panel attention" key={need}>
              <div className="panel-head">
                <h3>{NEEDS_LABEL[need] ?? need}</h3>
                <span className="tag warn">{gaps.length}</span>
              </div>
              <table>
                <thead>
                  <tr><th>As printed on the invoice</th><th>Invoice</th><th>Why it stopped</th></tr>
                </thead>
                <tbody>
                  {gaps.map((g, i) => (
                    <tr key={`${g.invoiceId}-${g.line}-${i}`}>
                      <td className="name">{g.description}</td>
                      <td className="t-dim t-small">{g.invoiceId} line {g.line}</td>
                      <td className="t-dim t-small">{g.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}

      {unreviewed.size > 0 && (
        <>
          <h2>Ingredients with no confirmed allergen source</h2>
          <div className="panel danger">
            <p className="note">
              Each blocks the allergen declaration of every dish it appears in. A supplier
              specification sheet or the packaging label closes it.
            </p>
            <table>
              <thead><tr><th>Ingredient</th><th className="num">Blocks</th><th>Dishes</th></tr></thead>
              <tbody>
                {[...unreviewed.entries()].map(([id, e]) => (
                  <tr key={id}>
                    <td className="name">{e.name}</td>
                    <td className="num">{e.dishes.length}</td>
                    <td className="t-dim t-small">{e.dishes.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {unconfirmedRecipes.length > 0 && (
        <>
          <h2>Recipes no chef has signed off</h2>
          <div className="panel attention">
            <p className="note">
              These can be costed, because a chef wants to see the number before deciding whether a
              draft is worth correcting. They cannot produce an allergen declaration: a drafted recipe
              is a proposal about what is in a dish.
            </p>
            <table>
              <thead><tr><th>Recipe</th><th>Drafted by</th></tr></thead>
              <tbody>
                {unconfirmedRecipes.map((r) => (
                  <tr key={r.id}>
                    <td className="name">{r.name}</td>
                    <td className="t-dim t-small">
                      {r.provenance.kind === 'ai_draft'
                        ? `${r.provenance.model}, ${(r.provenance.confidence * 100).toFixed(0)}% confidence`
                        : r.provenance.kind}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {noYield.length > 0 && (
        <>
          <h2>Trim yields never established</h2>
          <div className="panel">
            <p className="note">
              These are costed as if every gram bought reaches the plate. For meat, fish and produce
              that is usually wrong and always understates cost. Weighing one case in and the usable
              product out fixes each permanently.
            </p>
            <ul className="plain">
              {noYield.map((i) => (
                <li key={i.id} className="t-dim">{i.name} <span className="t-small">({i.category})</span></li>
              ))}
            </ul>
          </div>
        </>
      )}

      {total === 0 && noYield.length === 0 && (
        <p className="empty">Nothing is waiting. Every invoice line is priced and every ingredient reviewed.</p>
      )}
    </div>
  );
}
