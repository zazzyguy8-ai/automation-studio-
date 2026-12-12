import { loadView } from '../../../lib/workspace.js';
import { costRecipe } from '../../../costing/rollup.js';
import {
  deriveAllergens, menuDeclaration, ALLERGENS, ALLERGEN_META,
  type AllergenContribution, type UnconfirmedRecipe, type DerivedAllergens,
} from '../../../domain/allergens.js';

export const dynamic = 'force-dynamic';

/**
 * The sheet that goes on the wall.
 *
 * This is the deliverable: a kitchen prints it, a waiter reads it, and an
 * inspector asks for it. It therefore shows ONLY what can be stated. A dish
 * with an unverified ingredient is listed in a separate block saying it cannot
 * be declared yet, rather than being quietly left off the page where nobody
 * would notice it was missing.
 */
export default async function PrintAllergensPage() {
  const v = await loadView();
  const dishes = v.ws.data.recipes.filter((r) => r.kind === 'dish');

  const rows = dishes.map((dish) => {
    const contributions: AllergenContribution[] = [];
    const unconfirmed: UnconfirmedRecipe[] = [];
    costRecipe(dish.id, v.ws.ctx, contributions, unconfirmed);
    const derived: DerivedAllergens = deriveAllergens(contributions, unconfirmed);
    return { dish, derived, declaration: menuDeclaration(derived, 'sk') };
  });

  const declarable = rows.filter((r) => r.declaration.ok);
  const blocked = rows.filter((r) => !r.declaration.ok);
  const used = ALLERGENS.filter((a) =>
    declarable.some((r) => r.derived.contains.includes(a) || r.derived.mayContain.includes(a)),
  );

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="sheet">
      <header className="sheet-head">
        <div>
          <h1>{v.ws.data.restaurant.name}</h1>
          <div className="sheet-sub">Zoznam alergénov &middot; Allergen list</div>
        </div>
        <div className="sheet-meta">
          <div>Vypracované / prepared: <strong>{today}</strong></div>
          <div>Nariadenie (EÚ) č. 1169/2011, príloha II</div>
        </div>
      </header>

      <table className="sheet-table">
        <thead>
          <tr>
            <th>Jedlo / Dish</th>
            <th className="nums">Alergény</th>
            <th>Obsahuje</th>
          </tr>
        </thead>
        <tbody>
          {declarable.map(({ dish, declaration }) => (
            <tr key={dish.id}>
              <td className="dish">{dish.name}</td>
              <td className="nums">{declaration.ok ? (declaration.numbers || '—') : ''}</td>
              <td className="decl">
                {declaration.ok && declaration.line}
                {declaration.ok && declaration.mayContainLine && (
                  <div className="trace">{declaration.mayContainLine}</div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {used.length > 0 && (
        <section className="sheet-key">
          <h2>Legenda / Key</h2>
          <div className="key-grid">
            {used.map((a) => (
              <div key={a}>
                <span className="n">{ALLERGEN_META[a].number}</span> {ALLERGEN_META[a].sk}
                <span className="en"> — {ALLERGEN_META[a].en}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {blocked.length > 0 && (
        <section className="sheet-blocked">
          <h2>Nedeklarované / Not yet declarable</h2>
          <p>
            Tieto jedlá nemožno uviesť, kým sa neoverí zloženie uvedených surovín u dodávateľa.
            Obsluha musí hosťa odkázať na kuchyňu.
            <span className="en">
              {' '}These dishes cannot be listed until the named ingredients are verified against a
              supplier specification. Staff must refer the guest to the kitchen.
            </span>
          </p>
          <ul>
            {blocked.map(({ dish, derived }) => (
              <li key={dish.id}>
                <strong>{dish.name}</strong> — {derived.unreviewed.map((u) => u.name).join(', ')}
                {derived.unconfirmedRecipes.length > 0 && (
                  <> ({derived.unconfirmedRecipes.length} nepotvrdená receptúra)</>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="sheet-foot">
        Zostavené z receptúr a špecifikácií dodávateľov. Pri každej zmene receptúry je potrebné
        zoznam znovu vytlačiť. Prevádzkový nástroj, nenahrádza právne poradenstvo.
        <span className="en">
          {' '}Derived from recipes and supplier specifications; reprint whenever a recipe changes.
          Operational tool, not legal advice.
        </span>
      </footer>
    </div>
  );
}
