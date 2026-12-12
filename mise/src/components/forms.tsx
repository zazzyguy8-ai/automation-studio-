'use client';

import { useActionState } from 'react';
import { usePathname } from 'next/navigation';
import {
  reviewAllergensAction, confirmRecipeAction, linkProductAction,
  setPackSpecAction, setYieldAction, setMenuPriceAction, type ActionState,
} from '../app/actions.js';
import { ALLERGENS, ALLERGEN_META } from '../domain/allergens.js';

/**
 * The forms that close the items on "Needs a person".
 *
 * Each one asks for a name, because every change in this system carries
 * provenance, and each shows the refusal verbatim when the store rejects it.
 * The refusals are written to be read by a chef, so they are worth showing
 * rather than replacing with "invalid input".
 */

function Result({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <div className={`form-result ${state.ok ? 'good' : 'bad'}`}>
      {state.ok ? '✓ ' : ''}{state.message}
    </div>
  );
}

function Who() {
  return (
    <label className="field">
      <span>Your name</span>
      <input name="by" required minLength={2} placeholder="e.g. Jana" />
    </label>
  );
}

/**
 * Where to come back to once the change is saved. A review started on a dish
 * page should land back on that dish, not on the queue.
 */
function ReturnTo() {
  const path = usePathname();
  return <input type="hidden" name="returnTo" value={path} />;
}

export function ReviewAllergensForm({
  ingredientId, ingredientName,
}: { ingredientId: string; ingredientName: string }) {
  const [state, action, pending] = useActionState(reviewAllergensAction, {});
  return (
    <form action={action} className="form">
      <ReturnTo />
      <input type="hidden" name="ingredientId" value={ingredientId} />
      <p className="note t-small">
        Tick only what the specification actually states for <strong>{ingredientName}</strong>.
        Ticking nothing is a real answer and records that somebody checked — it is not the
        same as leaving it unreviewed.
      </p>

      <div className="allergen-grid">
        {ALLERGENS.map((a) => {
          const meta = ALLERGEN_META[a];
          return (
            <div className="allergen-row" key={a}>
              <div className="allergen-name">
                <span className="num">{meta.number}</span> {meta.sk}
                <span className="t-dim t-small"> {meta.en}</span>
              </div>
              <select name={`status-${a}`} defaultValue="">
                <option value="">absent</option>
                <option value="contains">contains</option>
                <option value="may_contain">may contain</option>
              </select>
              {meta.sources && (
                <select name={`source-${a}`} defaultValue="">
                  <option value="">source not stated</option>
                  {meta.sources.map((s) => (
                    <option key={s.key} value={s.key}>{s.en}</option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
      </div>

      <div className="form-row">
        <Who />
        <label className="field wide">
          <span>What did you read?</span>
          <input
            name="evidence" required minLength={3}
            placeholder="e.g. Bidfood specification sheet, November 2026"
          />
        </label>
      </div>
      <button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Record this review'}
      </button>
      <Result state={state} />
    </form>
  );
}

export function ConfirmRecipeForm({ recipeId, recipeName }: { recipeId: string; recipeName: string }) {
  const [state, action, pending] = useActionState(confirmRecipeAction, {});
  return (
    <form action={action} className="form inline">
      <ReturnTo />
      <input type="hidden" name="recipeId" value={recipeId} />
      <p className="note t-small">
        Signing off &ldquo;{recipeName}&rdquo; says the components and quantities match what the
        kitchen actually does. Until then it can be costed but cannot print an allergen line.
      </p>
      <div className="form-row">
        <Who />
        <button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Sign off this recipe'}
        </button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function LinkProductForm({
  productId, description, ingredients, suggestion,
}: {
  productId: string;
  description: string;
  ingredients: readonly { id: string; name: string }[];
  suggestion?: { id: string; name: string; score: number };
}) {
  const [state, action, pending] = useActionState(linkProductAction, {});
  return (
    <form action={action} className="form inline">
      <ReturnTo />
      <input type="hidden" name="productId" value={productId} />
      <p className="note t-small">
        &ldquo;{description}&rdquo;
        {suggestion && (
          <> &nbsp;·&nbsp; closest match: <strong>{suggestion.name}</strong>{' '}
            ({(suggestion.score * 100).toFixed(0)}% — a suggestion, not a match)</>
        )}
      </p>
      <div className="form-row">
        <label className="field wide">
          <span>This product is</span>
          <select name="ingredientId" required defaultValue={suggestion?.id ?? ''}>
            <option value="">choose an ingredient…</option>
            {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>
        <Who />
        <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Link'}</button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function PackSpecForm({ productId, description, current }: {
  productId: string; description: string; current: string;
}) {
  const [state, action, pending] = useActionState(setPackSpecAction, {});
  return (
    <form action={action} className="form inline">
      <ReturnTo />
      <input type="hidden" name="productId" value={productId} />
      <p className="note t-small">
        &ldquo;{description}&rdquo; — the invoice says <code>{current}</code>, which states no
        amount. Write what is physically in one unit.
      </p>
      <div className="form-row">
        <label className="field">
          <span>Pack contents</span>
          <input name="packSpec" required placeholder="6 x 800 g" />
        </label>
        <Who />
        <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function YieldForm({ ingredientId, ingredientName }: {
  ingredientId: string; ingredientName: string;
}) {
  const [state, action, pending] = useActionState(setYieldAction, {});
  return (
    <form action={action} className="form inline">
      <ReturnTo />
      <input type="hidden" name="ingredientId" value={ingredientId} />
      <div className="form-row">
        <label className="field">
          <span>{ingredientName}: usable %</span>
          <input name="percent" required inputMode="decimal" placeholder="68" />
        </label>
        <Who />
        <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
      </div>
      <p className="note t-small">
        Weigh one case in and the usable product out, then divide the second by the first.
      </p>
      <Result state={state} />
    </form>
  );
}

export function MenuPriceForm({ recipeId, current, suggested }: {
  recipeId: string; current: string; suggested?: string;
}) {
  const [state, action, pending] = useActionState(setMenuPriceAction, {});
  return (
    <form action={action} className="form inline">
      <ReturnTo />
      <input type="hidden" name="recipeId" value={recipeId} />
      <div className="form-row">
        <label className="field">
          <span>Menu price, incl. VAT (now {current})</span>
          <input name="grossEur" required inputMode="decimal" placeholder={suggested ?? '12.90'} />
        </label>
        <Who />
        <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Change price'}</button>
      </div>
      <Result state={state} />
    </form>
  );
}
