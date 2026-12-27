# Posts to get the first visitors, and why they are shaped this way

Ten days is not enough time for Google. A new site on a `github.io` sub-path
with no backlinks will not rank by early January whatever we write. That is not
pessimism, it is how indexing works: Google crawls a new site slowly and holds
it back from competitive positions for weeks to months.

So the first sale, if it happens in ten days, will not come from search. It
will come from putting the **free tools** in front of people who have the
problem today. These posts do that.

## The rules these follow, and why

Every one of them leads with the free tool, says plainly that you built it, and
does not mention the paid workbook unless the community allows promotion. That
is not politeness. It is the only version that works:

- Communities of logistics people are small and have long memories. One
  spam-shaped post gets the domain banned, and then that door is shut for good.
- A $19 spreadsheet is not an impulse buy from a stranger. The free calculator
  earns the trust; the workbook is what some fraction of those people buy later.
- Reddit and LinkedIn both down-rank link-first posts. Something useful with a
  link in it travels; a link with a sentence attached does not.

**Before posting anywhere, read that community's rules on self-promotion.** Some
ban it outright, some allow it on certain days, some require flair. Breaking the
rule wastes the one shot you get.

---

## 1. Reddit — r/freightbrokers, r/LogisticsNetworking, r/supplychain

Post one at a time, a few days apart. Not all three on one day.

**Title:** I built a free bulk freight class calculator — paste a CSV, get the
class for every row, nothing leaves your browser

**Body:**

> I kept re-doing the same density arithmetic in a spreadsheet every time a
> customer sent over a list of SKUs, so I built a tool for it.
>
> You paste or upload a CSV with dimensions and weight, and it returns the
> density and class for every row. It runs entirely in the browser — the file
> never gets uploaded anywhere, which mattered to me because the lists I was
> working with had customer data in them.
>
> Two things it does that I wanted and couldn't find for free:
>
> - It flags rows whose density sits within 5% of a band edge. Those are the
>   ones where the carrier's dimensioner and your tape measure disagree and you
>   get reclassified.
> - It's built on the 13-band scale from Docket 2025-1, not the old 11-band one.
>   A surprising number of calculators still return pre-July-2025 answers.
>
> No signup, no quote form, no email gate.
>
> [link to /tools/bulk-freight-class-calculator/]
>
> I'm not in freight full time — I built this because the arithmetic annoyed me.
> If it gets something wrong I'd genuinely like to know.

**Then stay in the thread.** Answer every comment, including the critical ones.
A post you abandon reads as advertising; a post you defend reads as a person.

---

## 2. Reddit — r/smallbusiness, r/ecommerce

For people who ship LTL occasionally and get surprised by it.

**Title:** If you ship pallets and keep getting hit with reclassification fees,
it's almost always one of two things

**Body:**

> Short version of something that cost me money before I understood it.
>
> LTL freight prices on class, and since July 2025 class is mostly just density
> — weight divided by cubic feet. Carriers measure your pallet on a dimensioner
> at the terminal. If their number differs from what you wrote on the bill of
> lading, they re-rate it and add a correction fee.
>
> Nearly every time, it comes down to:
>
> 1. **Measuring before wrapping.** Shrink wrap bulges, cartons overhang, loads
>    settle. Measure the finished unit, floor to the highest point, including
>    the pallet deck — that's about 5.5 inches you probably aren't counting.
> 2. **Estimating weight instead of weighing.** Packing-list weight leaves out
>    the pallet, the packaging and the dunnage. Their scale is certified. Yours
>    isn't.
>
> Round dimensions up and weight down. It costs a few dollars and removes the
> argument entirely, which is cheaper than one correction fee.
>
> I built a free calculator for the density part while working this out:
> [link to home page]. No signup. Happy to answer questions either way.

---

## 3. LinkedIn

Shorter, no link in the body — LinkedIn suppresses posts with outbound links.
Put the link in the first comment instead, immediately after posting.

> Most freight class calculators online still answer with the pre-July-2025
> system.
>
> NMFTA's Docket 2025-1 took the density scale from 11 bands to 13 and moved
> more than 2,000 commodities onto density-based classification. Supplement
> 2026-1 followed in May, and 2026-2 took effect on 12 December.
>
> If you haven't re-checked your most-shipped items since mid-2025, some of them
> now class differently — and because they're the items you ship most, the error
> repeats on every shipment.
>
> I built a free set of tools on the current scale: class, density, chargeable
> weight, pallet and container loading, and a bulk CSV classifier that runs in
> the browser so nothing gets uploaded.
>
> Link in the comments.

---

## What to expect, honestly

A Reddit post that lands well in a niche sub sends somewhere between fifty and
a few hundred visitors over a couple of days. A post that lands badly sends
almost none, and a post that breaks the rules gets removed.

At a realistic conversion rate for a $19 tool bought by people who found it
twenty minutes ago, a few hundred visitors is **maybe** one sale. That is the
honest arithmetic. It is not nothing, and it is far better odds than search in
the same window — but one post is unlikely to do it on its own.

The thing that compounds is that each of these also leaves a link, and links are
what eventually make the search traffic work.
