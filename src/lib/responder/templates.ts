import { measure, toGsm7 } from './gsm';
import { hhmm, openingPhrase, slovakDate, slovakReopenPhrase } from './hours';
import { TRADE_ASK, type Scenario, type ShopInput, type Tone } from './types';

/**
 * The twelve texts, and the budget that decides what fits.
 *
 * Every message is built to survive three hard constraints at once:
 *
 *  - It must name the shop. A text from an unknown number that does not say
 *    who it is reads as spam, and the customer deletes it. This is the single
 *    most important line in the product.
 *  - It must ask exactly one thing. Two questions in an SMS get one answer.
 *  - It must fit ONE segment after diacritics are folded. Not because a second
 *    segment is expensive, but because a shop that sees "3 SMS" next to a
 *    message cancels in month two.
 *
 * Extras (the emergency number, a booking link) are appended only while there
 * is room, in priority order, and whatever did not fit is reported rather than
 * silently dropped. That is the whole reason this is composition and not one
 * big template string per case.
 */

/** Characters kept in reserve so a long shop name cannot push a text over. */
const SEGMENT_BUDGET = 160;

interface Ctx {
  name: string;
  ask: string;
  callback: string;
  next_open: string;
  reopen_phrase: string;
  reopen_date: string;
  emergency: string | null;
  link: string | null;
}

function context(shop: ShopInput): Ctx {
  return {
    name: shop.name.trim(),
    ask: TRADE_ASK[shop.trade],
    callback: shop.callback_promise.trim(),
    // Absolute, never relative - see `openingPhrase`. A static rule on a
    // handset cannot say "zajtra" and still be right next Tuesday.
    next_open: openingPhrase(shop.hours),
    reopen_phrase: shop.holiday ? slovakReopenPhrase(shop.holiday.reopen_on) : '',
    reopen_date: shop.holiday ? slovakDate(shop.holiday.reopen_on) : '',
    emergency: shop.emergency_phone,
    link: shop.link,
  };
}

type Builder = (c: Ctx) => string;

const BASE: Record<Scenario, Record<Tone, Builder>> = {
  open_busy: {
    kratky: (c) => `Dobrý deň, ${c.name}. Nestihol som zdvihnúť, mám ruky v aute. Napíšte mi sem ${c.ask} a ozvem sa ${c.callback}.`,
    ludsky: (c) => `Dobrý deň, tu ${c.name}. Prepáčte, nestihol som Váš hovor, robím na aute. Napíšte mi sem ${c.ask} a ozvem sa ${c.callback}.`,
    vecny: (c) => `${c.name}: Váš hovor sme nestihli. Napíšte sem ${c.ask}, ozveme sa ${c.callback}.`,
  },
  after_hours: {
    kratky: (c) => `Dobrý deň, ${c.name}. Máme zatvorené, otvárame ${c.next_open}. Napíšte mi sem ${c.ask} a ozvem sa po otvorení.`,
    ludsky: (c) => `Dobrý deň, tu ${c.name}. Dnes už máme zatvorené, otvárame ${c.next_open}. Napíšte mi sem ${c.ask} a ozvem sa Vám po otvorení.`,
    vecny: (c) => `${c.name}: zatvorené, otvárame ${c.next_open}. Napíšte sem ${c.ask}, ozveme sa po otvorení.`,
  },
  closed_day: {
    kratky: (c) => `Dobrý deň, ${c.name}. Dnes máme zatvorené, otvárame ${c.next_open}. Napíšte mi sem ${c.ask} a ozvem sa.`,
    ludsky: (c) => `Dobrý deň, tu ${c.name}. Dnes máme zatvorené, otvárame ${c.next_open}. Napíšte mi sem ${c.ask} a ozvem sa Vám po otvorení.`,
    vecny: (c) => `${c.name}: dnes zatvorené, otvárame ${c.next_open}. Napíšte sem ${c.ask}.`,
  },
  holiday: {
    kratky: (c) => `Dobrý deň, ${c.name}. Máme zatvorené do ${c.reopen_date}. Napíšte mi sem ${c.ask} a ozvem sa Vám ako prvému.`,
    // Trimmed ("tu", "ako") because the day-name reopen phrase is long: with a
    // typical shop name the fuller wording landed on 163 septets, i.e. two
    // segments, which is exactly what this template set exists to avoid.
    ludsky: (c) => `Dobrý deň, ${c.name}. Cez sviatky máme zatvorené, otvárame ${c.reopen_phrase}. Napíšte mi sem ${c.ask} a ozvem sa Vám prvému.`,
    vecny: (c) => `${c.name}: cez sviatky zatvorené, otvárame ${c.reopen_phrase}. Napíšte sem ${c.ask}, ozveme sa po otvorení.`,
  },
};

/**
 * Extras, most valuable first.
 *
 * The emergency number outranks the link because a caller with a car on the
 * hard shoulder needs a human, not a web page. `applies` keeps the breakdown
 * line off trades that have no emergency case - a tyre shop telling someone to
 * ring an emergency number about winter tyres is noise.
 */
interface Extra {
  key: string;
  label: string;
  render: (c: Ctx) => string | null;
  applies: (s: Scenario) => boolean;
}

const EXTRAS: Extra[] = [
  {
    key: 'emergency',
    label: 'číslo na haváriu',
    render: (c) => (c.emergency ? ` Havária: ${c.emergency}.` : null),
    // Pointless while they are open and answering; valuable when they are not.
    applies: (s) => s !== 'open_busy',
  },
  {
    key: 'link',
    label: 'odkaz',
    render: (c) => (c.link ? ` ${c.link}` : null),
    applies: () => true,
  },
];

export interface ComposedText {
  text: string;
  omitted: string[];
}

/**
 * Build one message: base text, then extras while they fit in one GSM segment.
 *
 * Fit is measured on the FOLDED text, because that is what will actually be
 * sent. Measuring the diacritic version would reject every extra, since the
 * base alone is already over 70 characters in UCS-2.
 */
export function compose(scenario: Scenario, tone: Tone, shop: ShopInput): ComposedText {
  const c = context(shop);
  let text = BASE[scenario][tone](c).replace(/\s+/g, ' ').trim();
  const omitted: string[] = [];

  for (const extra of EXTRAS) {
    const piece = extra.render(c);
    if (piece === null) continue;
    if (!extra.applies(scenario)) { omitted.push(`${extra.label} (pre tento scenár nemá zmysel)`); continue; }
    const candidate = text + piece;
    if (measure(toGsm7(candidate)).units <= SEGMENT_BUDGET) text = candidate;
    else omitted.push(`${extra.label} (nezmestil sa do jednej SMS)`);
  }

  return { text, omitted };
}

/** Every (scenario, tone) pair, in a stable order the UI can rely on. */
export function composeAll(
  shop: ShopInput,
  scenarios: readonly Scenario[],
  tones: readonly Tone[],
): Array<{ scenario: Scenario; tone: Tone } & ComposedText> {
  const out: Array<{ scenario: Scenario; tone: Tone } & ComposedText> = [];
  for (const scenario of scenarios) {
    for (const tone of tones) out.push({ scenario, tone, ...compose(scenario, tone, shop) });
  }
  return out;
}

/** Human description of the window a scenario covers, for the rule export. */
export function windowLabel(scenario: Scenario, shop: ShopInput): string {
  const open = shop.hours.find((h) => h.open_min !== null);
  switch (scenario) {
    case 'open_busy':
      return open && open.open_min !== null && open.close_min !== null
        ? `počas otváracích hodín (napr. ${hhmm(open.open_min)}–${hhmm(open.close_min)})`
        : 'počas otváracích hodín';
    case 'after_hours':
      return 'v pracovný deň mimo otváracích hodín';
    case 'closed_day':
      return 'v dni, kedy je zatvorené celý deň';
    case 'holiday':
      return shop.holiday
        ? `od ${slovakDate(shop.holiday.from)} do ${slovakDate(shop.holiday.to)}`
        : 'počas sviatkov a dovolenky';
  }
}
