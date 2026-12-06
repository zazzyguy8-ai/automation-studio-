# Events and music — the qualifier

**Status: built, and it has never sent anything.** The scraper fills a Google
Sheet, this repo qualifies the rows, a human presses send. Two hundred scraped
a day, twenty worth writing to. Nobody sends two hundred.

```bash
npm run qualify -- run --sheet fixtures/sheets/events-week-1.csv --offline
```

Thirteen fixture rows, three sites served from `fixtures/sites`, no network, no
keys. It prints the verdicts and writes nothing until you add `--write`.

---

## Why events and music first

**Start where there is already proof.** The studio has one paid, published job:
a promo reel for an open air, shared by the organiser's own account, with an
unusually high share rate. Every promoter, club and festival in Slovakia and
Czechia is a prospect who can be shown a thing made for someone exactly like
them.

That is worth more than reach. "Here is what we made for an open air last
month" lands differently in a promoter's inbox than anything generic, and the
list is easy to build: clubs, festivals, promoters, labels, booking agencies,
and the venues they use.

**Widen later.** Car dealers and tuning shops suit the same night aesthetic,
and streetwear and gyms buy short video constantly. But a second vertical
before the first one has produced a client is a way of avoiding the first one.

## The handoff

The scraper and this repo share one Google Sheet, one row per company. The
scraper owns the left-hand columns and never writes to the right; this repo
owns the right and never edits the left.

A sheet rather than an API because it needs no code on either side, and because
a human can read it and overrule anything in it. A daily job reads the new
rows, writes the verdict columns back, and the rows marked `send` are what gets
written to.

The boundary is enforced rather than trusted. Every write goes through
`cellUpdates()` in `src/lib/qualify/sheet.ts`, which refuses a scraper column by
name — including `company`, which is the tempting one. A qualifier that can
quietly correct a company name is a qualifier nobody can audit: you would never
again know whether a row said what the scraper found or what the code decided it
should have found.

### Columns the scraper fills

| column | notes |
|---|---|
| `found_at` | ISO date. Dedupe key together with `domain`. |
| `company` | As they spell it. |
| `domain` | Bare host, no scheme. Empty is allowed; it is a signal. |
| `country` | SK, CZ, AT, PL. |
| `category` | club / festival / promoter / label / venue / agency / other |
| `instagram` | Handle without the `@`. |
| `followers` | Integer. `12k` is accepted too. |
| `last_post` | ISO date of their most recent post. |
| `posts_30d` | How many in the last thirty days. |
| `email` | Prefer a role address (`info@`, `booking@`) over a named person. |
| `source` | Where the scraper found it, so a bad source can be switched off. |

Role addresses first is not only politeness. A named person's address is
personal data under GDPR with everything that follows; `booking@` is a business
contact published to be written to. The scoring treats them differently and says
so in the row.

### Columns this repo fills

| column | notes |
|---|---|
| `score` | 0–5. Below 3 is never written to. |
| `verdict` | `send` / `skip` / `later` |
| `why` | One line: the specific reason this company, today. |
| `angle` | What to show them and what to say it is for, prefixed with the angle key. |
| `subject` | The subject line for this one company, in their language. |
| `checked_at` | ISO date, so a rerun does not redo the sheet. |
| `sent_at` | Set by `qualify sent` when you actually send. |
| `outcome` | `replied` / `meeting` / `no`. |

`sent_at` and `outcome` are two columns more than the original contract. They
are here because the tracking question — which category and which angle produced
replies — cannot be answered without them, and they are ours to write, so they
do not move the boundary.

**`why` is the test.** If it could be pasted into another row unchanged, the
lead is not qualified, it is just present. `whyProblems()` refuses a `why` that
names nothing belonging to this company, and the run reports that row and writes
nothing rather than filling the cell with something plausible.

### Two rows, one company

`found_at` + `domain` identifies a *row*. It does not identify a *company*: the
same club scraped on Tuesday and again on Friday is two rows and one business,
and writing to it twice is the fastest way to look like a machine. So the row is
keyed by the contract and the company by `identity()` — domain, else handle,
else slugged name — and the second row comes out as a `skip` naming the line
that already carries the verdict.

## Scoring

One point each, five maximum. Three is the floor.

| axis | awarded when | read from |
|---|---|---|
| Posts video already | a video embed on their own site | their site |
| Active | `posts_30d >= 4` | the sheet |
| Has something coming | a credible future date on their site | their site |
| Their current video is beatable | a human says so | a human |
| Reachable | a role address | the sheet |

Someone who posts only flyers has no budget line for this yet. A dead account
is a dead company. Something coming — an event announced, a release dated, a
venue opening — is a reason for them to need something *this month*. If their
content is already excellent they are a bad first client, not a good lead. And
reachable is a role address, because that is the one we are willing to write to.

### An axis has three states, not two

`unknown` exists because a site that returned 403, and a company with no website
at all, are not evidence of a company that posts no video. Scoring them as
`denied` quietly throws away the Instagram-native promoters, which in this
vertical is most of them. So:

- **`send`** — at or above the floor, *and* something is coming.
- **`later`** — at or above the floor with nothing dated (a good company and
  nothing to say to it today), or below the floor only because an axis could not
  be read (our gap, not their disqualification).
- **`skip`** — below the floor with everything known, or blocked outright.

The `send` rule follows from the `why` rule. The `why` has to be a reason to
write *today*, and "has something coming" is the only axis that is about today.

### Blockers, which override the score

- **No address.** There is nowhere to write, and this codebase constructs
  `info@domain` nowhere — not here, not in discovery.
- **Silent for more than 90 days.** A dead account is a dead company.
- **A consent market.** Not a scoring problem; a channel problem. See below.

### What the scraper's columns cannot answer

Of the five axes, exactly two can be read from the row: `active` and
`reachable`. Whether a company posts video, whether it has something coming, and
whether its video is beatable are nowhere in that row — so either this repo goes
and looks, or it guesses.

It goes and looks, at the one source that is public, quotable and theirs: their
own website, up to three pages, ranked towards `program` / `akcie` / `lineup`.
Video is a YouTube, Vimeo, TikTok, Instagram-reel, Facebook, `<video>` or stream
embed found in their markup. A date is read in Slovak, Czech or English
(`14. februára 2027`, `12. června 2027`, `18 July 2027`, `20.12.2027`,
`2027-03-09`) and carries the line it was read from, which becomes the first
line of the email. An undated `20.12.` only counts when the line it sits on
reads like an announcement, because opening hours and prices produce
day-and-month matches too.

**Beatable is deliberately not mechanised.** There is no honest mechanical read
of "their content is already excellent", so the point stays unawarded until a
human awards it. That caps an unreviewed row at 4, which is on purpose: a 5
should mean somebody actually watched their last three posts. It also means the
one time a human has to look at a company is after the machine has decided the
company is worth looking at.

## The email

Short, one link, one question, no attachment. The whole job of the email is to
get the video watched.

1. **A specific observation about them.** Their own line, quoted, with the date.
   Proof a person looked.
2. **What we made for an open air last month.** One link.
3. **What we would make for them**, named and concrete.
4. **One question that can be answered in a word.**

No pitch deck. No "I hope this email finds you well". No list of services — the
site has that and this email is not the site. `bodyProblems()` enforces all
four: a second link, an attachment, a template opener, never naming them, no
question, or missing the date that was the reason for writing all come back as
problems.

**The subject is theirs, not ours.** "Your December lineup" beats "Creative
studio introduction", and `subjectProblems()` refuses the second one by name. It
is written in the market's language — `Váš line-up 14. februára`,
`Váš line-up 12. června` — and it is the only prospect-facing copy this repo
writes.

**The four lines are a brief, not a draft.** This repo assembles the facts for
each line and leaves the writing to you, in your language and your voice. The
one thing a cold email has to prove is that a person looked, and four
machine-written Slovak lines prove the opposite. The brief makes writing them a
minute's work; it does not pretend to have done it.

## The Loom

One general video, remade when it stops working:

| | |
|---|---|
| 0:00 | the open-air reel playing, no voiceover for three seconds |
| 0:03 | who we are, one sentence |
| 0:10 | what this costs in time and money versus a shoot |
| 0:25 | two more pieces of work |
| 0:40 | what we would do for a promoter specifically |

Under a minute, always — and the beats live in code so the thing that degrades
first in outbound, the video getting longer, fails a test instead of a quarter.

For scores of four and five the first fifteen seconds are re-recorded with their
name and their account on screen. That is the only part worth personalising and
it is the part that gets watched. The brief prints exactly what to say.

## Sending

**Not from the main domain.** Cold volume from `friedmann-media.com` burns the
reputation of the address real clients reply to, and once it is in spam filters
it stays there. Buy a second domain, warm it for two weeks at low volume, send
from that, and link to the main site in the body. Set `MAIN_DOMAIN` and the
qualifier refuses to produce a sendable brief when `SENDER_EMAIL` is on it.

**Twenty a day from one mailbox** is under every threshold worth worrying about.
Two hundred is not, whatever the sender claims. `--budget` defaults to 20; rows
that would have been a send once it is spent are left *completely untouched* —
no `checked_at` — so tomorrow's run sees them again. Nothing is downgraded to
make the arithmetic work.

**Every email needs a real reply-to, a real company footer, and an opt-out that
works.** In the EU that is not optional, and it costs nothing. No brief is
sendable until `SENDER_EMAIL`, `SENDER_NAME` and the opt-out address produce a
working footer; a `noreply@` sender is refused outright.

### AT and PL are not SK and CZ

The country list in the brief was SK, CZ, AT and PL. Two of those four cannot be
cold-emailed on the same basis as the other two, and the repo already knew it:

| market | risk | why |
|---|---|---|
| **SK** | medium | Act 351/2011 §62: B2B to corporate addresses with a working opt-out. |
| **CZ** | medium | Act 480/2004: B2B to corporate addresses with an opt-out, accepted in practice. |
| **AT** | **high** | TKG §174: unsolicited commercial email requires prior consent, B2B included. |
| **PL** | **high** | Prawo komunikacji elektronicznej art. 398: prior consent required, B2B included, and UOKiK has fined for it. |

Poland was not in `src/lib/discovery/markets.ts` before this; it is now, mapped
high, with the citation. On a high-risk market the verdict is `skip` with the
regime quoted in the `why`, and the row says to use the phone, their own form,
or Instagram instead. `--ack-consent-markets` overrides it for an operator who
has read the note and decided, which mirrors how the outreach engine handles
Germany. This is an operational signal, not legal advice.

## Tracking

Replies go back into the sheet as `replied` / `meeting` / `no`:

```bash
npm run qualify -- sent    --sheet <sheet> --lines 4,7,9 --write
npm run qualify -- outcome --sheet <sheet> --line 4 --outcome meeting --write
npm run qualify -- report  --sheet <sheet>
```

After two weeks the question worth asking is not how many were sent — it is
which category and which angle produced replies, because that is what decides
what the scraper looks for next week. Both come straight out of the sheet: the
angle cell is prefixed with its key (`teaser/personal`, `series/standard`,
`reveal/personal`), so there is no second system to keep in step with it.

The key's second half is the Loom. If the personalised opener and the standard
one reply at the same rate, the re-record is not earning its fifteen minutes,
and the report says so. Below twenty sends it says something more useful: that
every rate on the page is arithmetic rather than a signal.

## Connecting the real sheet

Share the sheet with a Google service account as an Editor, then:

```bash
GOOGLE_SERVICE_ACCOUNT_JSON='{"client_email":"...","private_key":"..."}'
SHEET_TAB=Leads
npm run qualify -- run --sheet 'https://docs.google.com/spreadsheets/d/<id>/edit' --init-columns
# read it, then:
npm run qualify -- run --sheet '<same url>' --write
```

A service account because the job runs daily with nobody at the keyboard, and it
loses access the moment you unshare the sheet. Two REST endpoints and an RS256
assertion, no `googleapis` dependency. Writes are `RAW`, so a `why` that starts
with `=` lands in the cell as text rather than as a formula you have to debug. A
403 says to share the sheet with the service account's address, because that is
what a 403 means here nine times out of ten.

## What is deliberately not here

- **Sending.** No adapter, no API key, no "autosend when score is 5". The
  outreach engine in this repo already sends, with a kill switch and six gates,
  and this is not wired into it: twenty a day written by hand from a brief is
  the premise, and automating it would make the thing that works stop working.
- **A second vertical.** Car dealers, tuning shops, streetwear, gyms. After the
  first client, not before.
- **Instagram scraping.** The scraper owns that side of the boundary. If the
  left-hand columns are thin, that is a conversation about the scraper, and the
  `source` column is there so a bad source can be switched off.
