# Outreach

Two hundred scraped a day, twenty worth writing to. The scraper finds, this
repo qualifies, a human presses send. Nobody sends two hundred.

## Why events and music first

Start where there is already proof. The studio has one paid, published job —
a promo reel for an open air, shared by the organiser's account, with an
unusually high share rate. Every promoter, club and festival in Slovakia and
Czechia is a prospect who can be shown a thing made for someone exactly like
them.

That is worth more than reach. A cold email that says *here is what we made
for an open air last month* lands differently in a promoter's inbox than
anything generic, and the list is easy to build: clubs, festivals, promoters,
labels, booking agencies, and the venues they use.

Widen later. Car dealers and tuning shops suit the same night aesthetic, and
streetwear and gyms buy short video constantly. But a second vertical before
the first one has produced a client is a way of avoiding the first one.

## The handoff

The scraper and this repo share a Google Sheet. One row per company. The
scraper owns the left-hand columns and never writes to the right; this repo
owns the right and never edits the left.

A sheet rather than an API because it needs no code on either side, and
because a human can read it and overrule anything in it. A daily job reads
the new rows, writes the verdict columns back, and the rows marked `send`
are what gets written to.

### Columns the scraper fills

| column | notes |
| --- | --- |
| `found_at` | ISO date. Dedupe key together with `domain`. |
| `company` | As they spell it. |
| `domain` | Bare host, no scheme. Empty is allowed; it is a signal. |
| `country` | SK, CZ, AT, PL. |
| `category` | club / festival / promoter / label / venue / agency / other |
| `instagram` | Handle without the @. |
| `followers` | Integer. |
| `last_post` | ISO date of their most recent post. |
| `posts_30d` | How many in the last thirty days. |
| `email` | Prefer a role address (`info@`, `booking@`) over a named person. |
| `source` | Where the scraper found it, so a bad source can be switched off. |

Role addresses first is not only politeness. A named person's address is
personal data under GDPR with everything that follows; `booking@` is a
business contact published to be written to.

### Columns this repo fills

| column | notes |
| --- | --- |
| `score` | 0-5. Below 3 is never written to. |
| `verdict` | `send` / `skip` / `later` |
| `why` | One line: the specific reason this company, today. |
| `angle` | What to show them and what to say it is for. |
| `subject` | The subject line for this one company. |
| `checked_at` | ISO date, so a rerun does not redo the sheet. |

`why` is the test. If it could be pasted into another row unchanged, the
lead is not qualified, it is just present.

## Scoring

One point each, five maximum:

1. **Posts video already.** Someone who posts only flyers has no budget line
   for this yet.
2. **Active.** `posts_30d >= 4`. A dead account is a dead company.
3. **Has something coming.** An event announced, a release dated, a venue
   opening — a reason for them to need something *this month*.
4. **Their current video is beatable.** Honestly assessed. If their content
   is already excellent they are a bad first client, not a good one.
5. **Reachable.** A role address, and a named decision maker on the account
   or the site.

Three is the floor. Four and five get a personal Loom, three gets the
standard one.

## The email

Short, one link, one question, no attachment. The whole job of the email is
to get the video watched.

- **Subject**: their own thing, not ours. "Your December lineup" beats
  "Creative studio introduction".
- **Line one**: a specific observation about them. Proof a person looked.
- **Line two**: what we made for an open air last month, one link.
- **Line three**: what we would make for them, named and concrete.
- **Close**: one question that can be answered in a word.

No pitch deck. No "I hope this email finds you well". No list of services —
the site has that and this email is not the site.

## The Loom

One general video, remade when it stops working:

- 0:00 the Kissuca reel playing, no voiceover for three seconds
- 0:03 who we are, one sentence
- 0:10 what this costs in time and money versus a shoot
- 0:25 two more pieces of work
- 0:40 what we would do for a promoter specifically
- under a minute, always

For scores of four and five, re-record the first fifteen seconds with their
name and their account on screen. That is the only part worth personalising
and it is the part that gets watched.

## Sending

**Not from the main domain.** Cold volume from `friedmann-media.com` burns
the reputation of the address real clients reply to, and once it is in spam
filters it stays there. Buy a second domain, warm it for two weeks at low
volume, send from that, and link to the main site in the body.

Twenty a day from one mailbox is under every threshold worth worrying about.
Two hundred is not, whatever the sender claims.

Every email needs a real reply-to, a real company footer, and an opt-out
that works. In the EU that is not optional, and it costs nothing.

## Tracking

Replies go back into the sheet as `replied` / `meeting` / `no`. After two
weeks the question worth asking is not how many were sent — it is which
`category` and which `angle` produced replies, because that is what decides
what the scraper looks for next week.
