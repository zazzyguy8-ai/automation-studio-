import { loadView } from '../../lib/workspace.js';
import { costRecipe } from '../../costing/rollup.js';
import { suggestIngredient } from '../../ingest/match.js';
import {
  deriveAllergens, type AllergenContribution, type UnconfirmedRecipe,
} from '../../domain/allergens.js';
import {
  ReviewAllergensForm, ConfirmRecipeForm, LinkProductForm, PackSpecForm, YieldForm,
} from '../../components/forms.js';
import { Flash, flashFrom } from '../../components/flash.js';

export const dynamic = 'force-dynamic';

const NEEDS_LABEL: Record<string, string> = {
  product: 'This line refers to a product that is not in the catalogue.',
  ingredient_link: 'Which ingredient is this? Until it is linked, it has no price history.',
  weight: 'What is in this pack? The price cannot be divided without knowing.',
  unit: 'What unit is this? A bare number is refused rather than assumed.',
  review: 'Something about this line needs a second look.',
};

export default async function InboxPage(
  { searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> },
) {
  const flash = await flashFrom(searchParams);
  const v = await loadView();
  const ingredients = v.ws.data.ingredients.map((i) => ({ id: i.id, name: i.name }));

  const byNeed = new Map<string, typeof v.ws.gaps>();
  for (const gap of v.ws.gaps) {
    byNeed.set(gap.needs, [...(byNeed.get(gap.needs) ?? []), gap]);
  }

  // Each gap names an invoice line; the product behind it is what gets fixed.
  const productForGap = (invoiceId: string, line: number) => {
    const invoice = v.ws.data.invoices.find((i) => i.id === invoiceId);
    const row = invoice?.lines.find((l) => l.line === line);
    return row ? v.ws.products.get(row.supplierProductId) : undefined;
  };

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

      <Flash message={flash} />

      <div className="note-block">
        Everything in this system either has an answer or asks for one. Nothing is estimated into
        existence: a pack size that cannot be read does not become a guess, an unlinked product does
        not get matched on a hunch, and an unchecked ingredient does not become allergen-free. The
        cost of each of those mistakes is a figure that is wrong in a way nobody can see.
        Every answer below is recorded with your name and what you read.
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
              {gaps.map((g, i) => {
                const product = productForGap(g.invoiceId, g.line);
                const best = product
                  ? suggestIngredient(product.description, v.ws.data.ingredients, 1)[0]
                  : undefined;
                return (
                  <div className="gap" key={`${g.invoiceId}-${g.line}-${i}`}>
                    <div className="gap-head">
                      <strong>{g.description}</strong>
                      <span className="t-dim t-small">{g.invoiceId} line {g.line}</span>
                    </div>
                    <div className="t-dim t-small">{g.reason}</div>
                    {product && (need === 'weight' || need === 'unit') && (
                      <details className="closer">
                        <summary>State what is in the pack &rarr;</summary>
                        <PackSpecForm
                          productId={product.id}
                          description={product.description}
                          current={product.packSpec}
                        />
                      </details>
                    )}
                    {product && need === 'ingredient_link' && (
                      <details className="closer">
                        <summary>Link it to an ingredient &rarr;</summary>
                        <LinkProductForm
                          productId={product.id}
                          description={product.description}
                          ingredients={ingredients}
                          suggestion={best && {
                            id: best.ingredientId, name: best.name, score: best.score,
                          }}
                        />
                      </details>
                    )}
                  </div>
                );
              })}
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
            {[...unreviewed.entries()].map(([id, e]) => (
              <div className="gap" key={id}>
                <div className="gap-head">
                  <strong>{e.name}</strong>
                  <span className="t-dim t-small">
                    blocks {e.dishes.length}: {e.dishes.join(', ')}
                  </span>
                </div>
                <details className="closer">
                  <summary>Record a specification review &rarr;</summary>
                  <ReviewAllergensForm ingredientId={id} ingredientName={e.name} />
                </details>
              </div>
            ))}
          </div>
        </>
      )}

      {unconfirmedRecipes.length > 0 && (
        <>
          <h2>Recipes no chef has signed off</h2>
          <div className="panel attention">
            <p className="note">
              These can be costed, because a chef wants to see the number before deciding whether a
              draft is worth correcting. They cannot produce an allergen declaration: a drafted
              recipe is a proposal about what is in a dish.
            </p>
            {unconfirmedRecipes.map((r) => (
              <div className="gap" key={r.id}>
                <div className="gap-head">
                  <strong>{r.name}</strong>
                  <span className="t-dim t-small">
                    {r.provenance.kind === 'ai_draft'
                      ? `drafted by ${r.provenance.model}, ${(r.provenance.confidence * 100).toFixed(0)}% confidence`
                      : r.provenance.kind}
                  </span>
                </div>
                <details className="closer">
                  <summary>Sign it off &rarr;</summary>
                  <ConfirmRecipeForm recipeId={r.id} recipeName={r.name} />
                </details>
              </div>
            ))}
          </div>
        </>
      )}

      {noYield.length > 0 && (
        <>
          <h2>Trim yields never established</h2>
          <div className="panel">
            <p className="note">
              These are costed as if every gram bought reaches the plate. For meat, fish and produce
              that is usually wrong and always understates cost — so the food cost on this page is,
              for these, the optimistic version.
            </p>
            {noYield.map((i) => (
              <div className="gap" key={i.id}>
                <div className="gap-head">
                  <strong>{i.name}</strong>
                  <span className="t-dim t-small">{i.category}</span>
                </div>
                <details className="closer">
                  <summary>Record a weighed yield &rarr;</summary>
                  <YieldForm ingredientId={i.id} ingredientName={i.name} />
                </details>
              </div>
            ))}
          </div>
        </>
      )}

      {total === 0 && noYield.length === 0 && (
        <p className="empty">Nothing is waiting. Every invoice line is priced and every ingredient reviewed.</p>
      )}
    </div>
  );
}
