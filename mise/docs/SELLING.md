# Selling Mise

An honest assessment of what this is worth, what it can be sold as today, and
what is still missing. Written to be argued with, not to be encouraging.

---

## The EUR 500 question

**EUR 500 as a one-off setup fee is realistic. EUR 500 a month is not.**

A Slovak independent bistro doing EUR 25,000 a month pays roughly EUR 25–40 a
month for its POS. EUR 500 a month would be ten to twenty times its entire
software budget, for a category it has survived without. That sale does not
close, and chasing it wastes the months that matter.

EUR 500 **once** is about one day's revenue for the same restaurant, and it
buys a thing they can hold: their costings, their allergen sheet, their system
set up and working. That is a decision an owner makes in one conversation,
without a committee and without a trial.

So the package is:

> **Costing & Compliance Setup — EUR 500, fixed price.**
> We load your suppliers, your recipes and your last three months of invoices.
> You get a costing for every dish, a margin report, and a printed allergen
> sheet that meets Regulation (EU) 1169/2011. Two hours of your chef's time.
>
> **Keeping it live — EUR 49 a month**, optional, cancel any time.
> New invoices go in, prices stay current, the allergen sheet stays right.

The monthly is deliberately low. It is not where the money is at this stage;
it is what stops the EUR 500 deliverable going stale and becoming a reason
not to refer you.

## Why they say yes

Three reasons, in the order they actually work:

1. **The allergen sheet is legally required and most kitchens' version is
   wrong.** Article 44 of 1169/2011 makes declaration mandatory for
   non-prepacked food. Nearly every independent restaurant has a folder that
   has drifted from the kitchen. This is the only part of the pitch where
   *not buying* has a defined downside, so it is what gets the meeting.

2. **The variance number is a figure they have never seen.** In the demo:
   food cost is 26.4% on the recipes and 27.2% on the stock. A P&L reports one
   blended number and cannot separate those. The gap is EUR 138 a month,
   EUR 1,657 a year, on a EUR 18,000-a-month restaurant. That is three times
   the setup fee, found in month one.

3. **Price creep is invisible and expensive.** Butter up 28.5% is EUR 714 a
   year at current volume. They know butter went up. They do not know what it
   costs them, which dishes carry it, or that Metro is 17% cheaper than
   Bidfood on the parmesan — EUR 503 a year on one line.

Lead with the allergen sheet. Prove the setup with the variance number. The
price watch is what makes them keep paying.

## Why they say no

Write these down before the meeting, because they are all fair.

- **"We already know our costs."** They know their food-cost percentage. They
  do not know it per dish, and they have never compared theoretical to actual.
  The demo's own soup at 44.4% food cost is the kind of thing that is invisible
  in a blended number. Do not argue — show the dish list.
- **"We don't have time."** Correct, and this is the real objection. The answer
  has to be that *you* do the setup, not them. Two hours of the chef's time is
  the whole ask, and it is mostly confirming drafts.
- **"Our POS does this."** Dotykačka and Storyous do sales reporting, not
  recipe costing against invoice prices, and neither produces an allergen
  declaration from the recipe tree. Ask what their theoretical-vs-actual
  variance was last month.
- **"What happens when you disappear?"** Fair for a one-person vendor. The
  answer is the printed sheets and a JSON export they keep. Say so first,
  before they ask.

## Can EUR 500 be delivered profitably?

Honestly: **on the first restaurant, probably not. From the third or fourth,
comfortably.**

The setup work is:

| | First customer | Fifth customer |
|---|---|---|
| Suppliers and products from invoices | ~1 h | ~1 h |
| Recipes (40 dishes, from the menu + chef) | ~3 h | ~2 h |
| Allergen review (~60 ingredients) | ~4 h | ~1 h |
| Checking the numbers before handover | ~1 h | ~1 h |
| **Total** | **~9 h** | **~5 h** |

At EUR 500 that is EUR 55/hour falling to EUR 100/hour. The collapsing line is
the allergen review, and the reason matters: **bryndza is bryndza in every
restaurant in Slovakia.** A shared ingredient library — reviewed once, reused
with each restaurant confirming its own suppliers — is what turns this from
consulting into a product. It is the single highest-value thing not yet built.

The recipe line collapses for a different reason: the AI draft. A photographed
menu plus the catalogue produces drafts the chef corrects, and correcting is
roughly five times faster than authoring. That already works; it just needs an
ANTHROPIC_API_KEY.

## What must be true before taking money

These are not polish. Each one is a reason a customer would be right to ask
for a refund.

1. **Verify the Slovak allergen numbering against a primary source.** The
   practice of printing bare Annex II numbers on menus is a widely used
   convention; I could not confirm it against Slovak legislation or a ŠVPS
   guidance document. Annex II's own ordering is from the Regulation and is
   not in doubt. If the convention is wrong, the central deliverable is wrong.
   **Do this first. It is a half-day and it gates everything.**
2. **Run one restaurant end to end for free.** Not a pilot with a discount — a
   genuine free setup in exchange for honest feedback and a reference. Every
   assumption in this document is reasoning from research, not from a kitchen.
3. **Decide what happens to their data.** Today it is a JSON file on one
   machine. That is fine for one customer and indefensible for five. A
   customer will ask where their recipes live, and "on my laptop" ends the
   conversation.
4. **Write the one-page handover.** What they got, what it means, what they
   must do when a recipe changes. Without it the allergen sheet goes stale in
   six weeks and the reference is lost.

## What is missing for a second product tier

In rough order of what a customer would pay more for:

- **Shared ingredient and allergen library** across restaurants. Turns setup
  from hours into minutes and is the real moat.
- **Multi-tenant with accounts.** Required before customer three.
- **POS import.** Sales currently arrive as a list. Dotykačka and Storyous
  exports are the two that matter in this market.
- **A photographed-invoice pipeline** a restaurant runs themselves: phone
  photo, lines read, confirm. The reader exists; the loop does not.
- **Price alerts by email** on the Monday after a delivery, which is the
  moment the information is worth something.

## What is deliberately not on that list

Ordering, supplier EDI, stock counting apps, labour scheduling, reservations,
multi-site roll-ups. Every one is a different product, and each would make the
thing above harder to sell by making it harder to explain.

---

## One-paragraph pitch

> Your menu is priced on last year's costs. Mise reads your supplier invoices,
> costs every dish against what you actually pay this week, and shows you which
> dishes earn and which ones do not — including the gap between what your
> recipes say you used and what your stocktake says you used, which is money
> leaving the building that a P&L cannot show you. The same recipe data prints
> your allergen declaration under EU 1169/2011, so keeping it current stops
> being paperwork. Setup is EUR 500 and two hours of your chef's time.
