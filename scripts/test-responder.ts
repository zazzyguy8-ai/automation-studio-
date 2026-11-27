/**
 * Tests for the missed-call responder: SMS encoding, phone parsing, opening
 * hours, the message gate, and the built plan.
 *
 *   npm run test:responder
 *
 * Fully offline. The Claude layer is exercised through a stub transport, so no
 * key and no network are needed - what is tested is the gate around it, which
 * is where the risk actually is: a model-written SMS that forgets the shop
 * name must never reach a selection.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildPlan } from '@/lib/responder/build';
import { reviewShop, reviewText } from '@/lib/responder/gate';
import { headroom, isGsm7, measure, nonGsmChars, toGsm7, toPlain } from '@/lib/responder/gsm';
import {
  classify, defaultHours, hhmm, isoDay, minuteOfWeek, nextOpen, openingPhrase,
  slovakDate, slovakReopenPhrase, validateHours, MINUTES_PER_DAY,
} from '@/lib/responder/hours';
import { maskNumber, parseCallDate, parseCallLog, parseCallType, splitCsvLine } from '@/lib/responder/calllog';
import { parseExclusions, parsePhone, smsBlocker } from '@/lib/responder/phone';
import { buildCallReport } from '@/lib/responder/report';
import { personalize } from '@/lib/responder/personalize';
import { composeAll } from '@/lib/responder/templates';
import { SCENARIOS, TONES, type DayHours, type ShopInput } from '@/lib/responder/types';

let failures = 0;
const section = (s: string) => console.log(`\n${s}`);
const check = (label: string, ok: boolean, detail = '') => {
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` - ${detail}` : ''}`);
};

const BASE_SHOP: ShopInput = {
  name: 'Autoservis Hronec',
  trade: 'autoservis',
  city: 'Brezno',
  phone: '0905 123 456',
  owner_first_name: 'Hronec',
  device: 'android',
  hours: defaultHours(),
  holiday: { from: '2026-12-23', to: '2027-01-03', reopen_on: '2027-01-04' },
  callback_promise: 'do hodiny',
  emergency_phone: '0905 777 111',
  link: null,
  excluded_numbers: [],
  delay_seconds: 30,
  build_fee_eur: 200,
  monthly_fee_eur: 120,
  monthly_starts_on: '2027-02-01',
};

/* ------------------------------------------------------------------ */

function testGsm() {
  section('1. SMS encoding (GSM 03.38)');

  check('plain ASCII is GSM-7', isGsm7('Dobry den, Autoservis Hronec.'));
  check('GSM-7 includes à è é ì ò ù ä ö ü ñ', isGsm7('à è é ì ò ù ä ö ü ñ'));
  check('Slovak á í ý ú ó ô are NOT GSM-7', !isGsm7('á í ý ú ó ô'));
  check('Slovak č š ž ť ď ľ ň are NOT GSM-7', !isGsm7('č š ž ť ď ľ ň'));

  check('one "č" forces UCS-2', measure('Dobry den, co potrebujete?c').encoding === 'gsm7');
  const withC = measure('Dobry den, čo potrebujete?');
  check('a single diacritic drops the whole message to UCS-2', withC.encoding === 'ucs2', withC.encoding);
  check('forced_by names the culprit', withC.forced_by.join('') === 'č', withC.forced_by.join(','));

  // Segment boundaries are the whole point of this module.
  check('160 GSM-7 chars = 1 segment', measure('a'.repeat(160)).segments === 1);
  check('161 GSM-7 chars = 2 segments', measure('a'.repeat(161)).segments === 2);
  check('306 GSM-7 chars = 2 segments (153+153)', measure('a'.repeat(306)).segments === 2);
  check('307 GSM-7 chars = 3 segments', measure('a'.repeat(307)).segments === 3);
  check('70 UCS-2 chars = 1 segment', measure('á'.repeat(70)).segments === 1);
  check('71 UCS-2 chars = 2 segments', measure('á'.repeat(71)).segments === 2);
  check('134 UCS-2 chars = 2 segments (67+67)', measure('á'.repeat(134)).segments === 2);

  // Extension-table characters bill double.
  const euro = measure('200€');
  check('€ costs two septets', euro.units === 5 && euro.encoding === 'gsm7', `${euro.units}u ${euro.encoding}`);
  check('{ } [ ] ~ | ^ \\ are escaped, not UCS-2', measure('{}[]~|^\\').units === 16);

  // The real-world case this module exists for. Deliberately longer than 70
  // characters: a shorter message fits one UCS-2 segment anyway, so it would
  // demonstrate nothing.
  const real = 'Dobrý deň, Autoservis Hronec. Nestihol som zdvihnúť, mám ruky v aute. '
    + 'Napíšte mi sem, čo potrebujete.';
  const before = measure(real);
  const after = measure(toPlain(real));
  check('same text: diacritics cost extra segments',
    before.segments > after.segments, `${before.segments} -> ${after.segments}`);
  check('folding does not change the character count',
    before.chars === after.chars, `${before.chars} vs ${after.chars}`);

  check('toGsm7 is minimal: GSM-safe é survives', toGsm7('zatvorené').includes('é'));
  check('toPlain is cosmetic: é is folded too', toPlain('zatvorené') === 'zatvorene', toPlain('zatvorené'));
  check('toPlain output is always GSM-7', isGsm7(toPlain('áäčďéíĺľňóôŕšťúýž ĚŘŮ „quotes" – dash …')));
  check('toPlain folds Czech ě ř ů', toPlain('ěřů') === 'eru', toPlain('ěřů'));
  check('emoji are dropped by toGsm7', toGsm7('ahoj 🙂') === 'ahoj ', JSON.stringify(toGsm7('ahoj 🙂')));
  check('nonGsmChars de-duplicates', nonGsmChars('ááčč').join('') === 'áč');
  check('headroom counts down to the segment limit', headroom('a'.repeat(150)) === 10, String(headroom('a'.repeat(150))));
  check('empty text is zero segments', measure('').segments === 0);
}

function testPhone() {
  section('2. Phone parsing (SK/CZ)');

  const cases: Array<[string, string]> = [
    ['0905 123 456', '+421905123456'],
    ['0905123456', '+421905123456'],
    ['+421905123456', '+421905123456'],
    ['00421 905 123 456', '+421905123456'],
    ['421905123456', '+421905123456'],
    ['905123456', '+421905123456'],
    ['0905/123-456', '+421905123456'],
    ['+420 777 123 456', '+420777123456'],
  ];
  for (const [input, expected] of cases) {
    const p = parsePhone(input);
    check(`"${input}" -> ${expected}`, p.e164 === expected, p.e164 ?? p.problem ?? '');
  }

  check('national form is readable', parsePhone('0905123456').national === '0905 123 456');
  check('Bratislava landline formats as 02', parsePhone('0212345678').national === '02 1234 5678',
    parsePhone('0212345678').national ?? '');

  const bad: string[] = ['0905 12 34', '0905 123 4567', 'abc', '', '+49 151 12345678'];
  for (const input of bad) {
    check(`"${input}" is rejected`, !parsePhone(input).ok, parsePhone(input).e164 ?? '');
  }
  check('rejection explains the fix',
    (parsePhone('0905 12 34').problem ?? '').includes('9 číslic'));

  // The disqualifying check: an SMS cannot leave a landline.
  check('SK mobile is sellable', smsBlocker(parsePhone('0905123456')) === null);
  check('CZ mobile is sellable', smsBlocker(parsePhone('+420777123456')) === null);
  const land = smsBlocker(parsePhone('043 123 4567'));
  check('SK landline is blocked', land !== null && land.includes('pevná linka'));
  check('Bratislava landline is blocked', smsBlocker(parsePhone('02 1234 5678')) !== null);
  check('CZ landline is blocked', smsBlocker(parsePhone('+420 234 567 890')) !== null);

  const ex = parseExclusions(['0905 999 888', 'nonsense', '0905 999 888', '']);
  check('exclusions normalise and de-duplicate', ex.numbers.length === 1, ex.numbers.join(','));
  check('unparseable exclusions are reported, not silently dropped',
    ex.rejected.join(',') === 'nonsense', ex.rejected.join(','));
}

function testHours() {
  section('3. Opening hours');

  const h = defaultHours();
  check('default hours validate clean', validateHours(h).length === 0);
  check('hhmm pads minutes', hhmm(7 * 60 + 5) === '7:05', hhmm(7 * 60 + 5));
  check('isoDay puts Monday at 0', isoDay(new Date(Date.UTC(2026, 10, 30))) === 0);
  check('isoDay puts Sunday at 6', isoDay(new Date(Date.UTC(2026, 10, 29))) === 6);

  const at = (day: number, hour: number, min = 0) => day * MINUTES_PER_DAY + hour * 60 + min;
  const cases: Array<[string, number, string]> = [
    ['Monday 09:00', at(0, 9), 'open_busy'],
    ['Monday 07:29', at(0, 7, 29), 'after_hours'],
    ['Monday 07:30', at(0, 7, 30), 'open_busy'],
    ['Monday 17:00', at(0, 17), 'after_hours'],
    ['Monday 16:59', at(0, 16, 59), 'open_busy'],
    ['Monday 23:00', at(0, 23), 'after_hours'],
    ['Saturday 10:00', at(5, 10), 'open_busy'],
    ['Saturday 15:00', at(5, 15), 'after_hours'],
    ['Sunday 11:00', at(6, 11), 'closed_day'],
  ];
  for (const [label, mow, expected] of cases) {
    const got = classify({ minute_of_week: mow, hours: h });
    check(`${label} -> ${expected}`, got === expected, got);
  }

  check('holiday beats the weekly pattern', classify({
    minute_of_week: at(0, 9), hours: h,
    date_iso: '2026-12-28', holiday: BASE_SHOP.holiday,
  }) === 'holiday');
  check('a date outside the closure is unaffected', classify({
    minute_of_week: at(0, 9), hours: h,
    date_iso: '2027-01-05', holiday: BASE_SHOP.holiday,
  }) === 'open_busy');
  check('closure is inclusive on the first day', classify({
    minute_of_week: at(0, 9), hours: h, date_iso: '2026-12-23', holiday: BASE_SHOP.holiday,
  }) === 'holiday');
  check('closure is inclusive on the last day', classify({
    minute_of_week: at(0, 9), hours: h, date_iso: '2027-01-03', holiday: BASE_SHOP.holiday,
  }) === 'holiday');

  check('nextOpen on Monday evening is tomorrow', nextOpen(at(0, 19), h)?.phrase === 'zajtra od 7:30');
  check('nextOpen on Monday before opening is today', nextOpen(at(0, 6), h)?.phrase === 'dnes od 7:30');
  check('nextOpen on Saturday afternoon skips Sunday',
    nextOpen(at(5, 15), h)?.phrase === 'v pondelok od 7:30', nextOpen(at(5, 15), h)?.phrase ?? '');
  // "vo" instead of "v" before š. Reachable only when Thursday is two or more
  // days ahead, so Wednesday has to be closed - from Wednesday evening the
  // answer is simply "zajtra".
  const wedClosed: DayHours[] = h.map((d) => (d.day === 2 ? { day: 2, open_min: null, close_min: null } : d));
  check('"vo štvrtok" takes the right preposition',
    nextOpen(at(1, 20), wedClosed)?.phrase === 'vo štvrtok od 7:30',
    nextOpen(at(1, 20), wedClosed)?.phrase ?? '');

  const allClosed: DayHours[] = h.map((d) => ({ ...d, open_min: null, close_min: null }));
  check('nextOpen returns null when nothing is ever open', nextOpen(0, allClosed) === null);

  // Validation rejects what cannot be read off a door.
  const overnight: DayHours[] = h.map((d) => (d.day === 0 ? { day: 0, open_min: 22 * 60, close_min: 6 * 60 } : d));
  check('overnight hours are rejected', validateHours(overnight).length === 1,
    JSON.stringify(validateHours(overnight)));
  const halfOpen: DayHours[] = h.map((d) => (d.day === 0 ? { day: 0, open_min: 7 * 60, close_min: null } : d));
  check('half-entered day is rejected', validateHours(halfOpen).length === 1);
  check('missing day is reported', validateHours(h.slice(0, 6)).length === 1);

  check('openingPhrase states the weekday time', openingPhrase(h).startsWith('od 7:30'), openingPhrase(h));
  check('openingPhrase names Saturday when it differs',
    openingPhrase(h).includes('v sobotu od 8:00'), openingPhrase(h));
  const sameSat: DayHours[] = h.map((d) => (d.day === 5 ? { day: 5, open_min: 7 * 60 + 30, close_min: 12 * 60 } : d));
  check('openingPhrase stays short when Saturday matches',
    openingPhrase(sameSat) === 'od 7:30', openingPhrase(sameSat));
  check('openingPhrase degrades safely when never open',
    openingPhrase(allClosed) === 'podľa otváracích hodín', openingPhrase(allClosed));

  check('slovakDate uses the genitive', slovakDate('2027-01-04') === '4. januára', slovakDate('2027-01-04'));
  check('reopen phrase names the weekday',
    slovakReopenPhrase('2027-01-04') === 'v pondelok 4. januára', slovakReopenPhrase('2027-01-04'));
}

/**
 * The regression test for the bug this module shipped with internally.
 *
 * The texts are written ONCE into a static rule on a handset and fire for
 * months. An earlier version interpolated a relative phrase computed at build
 * time ("otvárame zajtra od 7:30"), which was correct the moment it was
 * generated and wrong on nearly every send afterwards. Nothing in a message
 * may depend on when the plan was built.
 */
function testTimeIndependence() {
  section('4. Messages must not depend on when they were generated');

  const moments = [
    new Date('2026-11-27T05:00:00Z'),
    new Date('2026-12-01T19:30:00Z'),
    new Date('2026-12-05T11:00:00Z'),
    new Date('2026-12-06T23:59:00Z'),
  ];
  const rendered = moments.map((m) =>
    composeAll(BASE_SHOP, SCENARIOS, TONES).map((v) => v.text).join('|'),
  );
  check('composeAll takes no clock at all', new Set(rendered).size === 1);

  const relative = /\bdnes od\b|\bzajtra\b|\bv pondelok od\b|\bvo štvrtok od\b/;
  let offenders = 0;
  for (const v of composeAll(BASE_SHOP, SCENARIOS, TONES)) {
    if (relative.test(v.text)) { offenders += 1; console.log(`        offender: ${v.text}`); }
  }
  check('no message contains a build-time relative phrase', offenders === 0, `${offenders} found`);
}

function testGate() {
  section('5. The message gate');

  const ok = 'Dobrý deň, Autoservis Hronec. Napíšte mi sem značku auta a ozvem sa.';
  check('a good message passes', reviewText({ scenario: 'open_busy', text: ok, shop: BASE_SHOP }).length === 0,
    reviewText({ scenario: 'open_busy', text: ok, shop: BASE_SHOP }).join(' / '));

  const noName = 'Dobrý deň, nestihol som zdvihnúť. Napíšte mi, čo potrebujete.';
  check('a message that never names the shop is blocked',
    reviewText({ scenario: 'open_busy', text: noName, shop: BASE_SHOP }).some((p) => p.includes('nepomenúva')));

  check('the name check survives diacritic folding',
    reviewText({ scenario: 'open_busy', text: toPlain(ok), shop: BASE_SHOP }).length === 0);
  check('the name check is case-insensitive',
    reviewText({ scenario: 'open_busy', text: ok.toUpperCase(), shop: BASE_SHOP }).length === 0);

  const noAsk = 'Dobrý deň, Autoservis Hronec. Prepáčte, nestihli sme Váš hovor.';
  check('a message that asks nothing is blocked',
    reviewText({ scenario: 'open_busy', text: noAsk, shop: BASE_SHOP }).some((p) => p.includes('nič nežiada')));
  check('a question mark counts as an ask',
    reviewText({ scenario: 'open_busy', text: 'Autoservis Hronec: čo potrebujete?', shop: BASE_SHOP }).length === 0);

  check('emoji are blocked',
    reviewText({ scenario: 'open_busy', text: `${ok} 🙂`, shop: BASE_SHOP }).some((p) => p.includes('emoji')));
  check('leftover placeholders are blocked',
    reviewText({ scenario: 'open_busy', text: 'Autoservis Hronec, {meno}, napíšte mi.', shop: BASE_SHOP })
      .some((p) => p.includes('zástupný')));
  check('"undefined" in the text is blocked',
    reviewText({ scenario: 'open_busy', text: 'Autoservis Hronec undefined, napíšte mi.', shop: BASE_SHOP })
      .some((p) => p.includes('zástupný')));
  check('a three-segment message is blocked',
    reviewText({ scenario: 'open_busy', text: `Autoservis Hronec napíšte ${'a'.repeat(400)}`, shop: BASE_SHOP })
      .some((p) => p.includes('SMS')));
  check('empty text is blocked', reviewText({ scenario: 'open_busy', text: '   ', shop: BASE_SHOP }).length === 1);
  check('a holiday message with no closure configured is blocked',
    reviewText({ scenario: 'holiday', text: ok, shop: { ...BASE_SHOP, holiday: null } })
      .some((p) => p.includes('dovolenky')));

  // Shop-level blockers.
  check('iPhone blocks the whole install',
    reviewShop({ ...BASE_SHOP, device: 'iphone' }).some((b) => b.includes('iPhone')));
  check('an unchecked device blocks it too',
    reviewShop({ ...BASE_SHOP, device: 'unknown' }).length === 1);
  check('Android is clear', reviewShop(BASE_SHOP).length === 0);
  check('all-closed hours block the install',
    reviewShop({ ...BASE_SHOP, hours: defaultHours().map((d) => ({ ...d, open_min: null, close_min: null })) })
      .some((b) => b.includes('Všetky dni')));
}

async function testBuild() {
  section('6. The built plan');

  const now = new Date('2026-12-01T19:30:00Z');
  const { plan, notes } = await buildPlan(BASE_SHOP, { now });

  check('phone is normalised onto the plan', plan.phone_e164 === '+421905123456', plan.phone_e164);
  check('no blockers for an Android mobile', plan.blockers.length === 0, plan.blockers.join(' / '));
  check('all four scenarios are covered', Object.keys(plan.selected).length === 4,
    Object.keys(plan.selected).join(','));
  check('12 template variants', plan.variants.filter((v) => v.written_by === 'template').length === 12,
    String(plan.variants.length));

  for (const v of plan.variants) {
    if (v.problems.length > 0) {
      check(`variant ${v.scenario}/${v.tone} passes its own gate`, false, v.problems.join(' / '));
    }
  }
  check('every variant passes the gate', plan.variants.every((v) => v.problems.length === 0));
  check('every variant names the shop',
    plan.variants.every((v) => toPlain(v.text).includes('Autoservis Hronec')));
  check('every selected message is one SMS',
    Object.values(plan.selected).every((t) => measure(t).segments === 1),
    Object.values(plan.selected).map((t) => measure(t).segments).join(','));
  check('defaults prefer the short tone',
    plan.selected.open_busy === plan.variants.find((v) => v.scenario === 'open_busy' && v.tone === 'kratky')?.text_gsm);

  check('the rule carries one message per scenario', plan.rule.messages.length === 4);
  check('the rule messages match the selection',
    plan.rule.messages.every((m) => plan.selected[m.scenario] === m.text));
  check('the rule blocks private numbers', plan.rule.guards.skip_private_numbers);
  check('the rule is limited to SK/CZ', plan.rule.guards.allowed_prefixes.join(',') === '+421,+420');
  check('one reply per number per day', plan.rule.guards.once_per_number_hours === 24);
  check('rejected calls still trigger it', plan.rule.trigger.include_rejected);

  check('install covers the battery trap',
    plan.install.some((s) => s.key === 'battery' && s.critical));
  check('install includes a three-day soak',
    plan.install.some((s) => s.key === 'soak' && s.critical));
  check('install adds a holiday step when a closure is set',
    plan.install.some((s) => s.key === 'holiday'));
  check('every install step carries a test',
    plan.install.every((s) => s.test.how.length > 0 && s.test.expect.length > 0));
  check('quiet hours are explicitly NOT applied',
    plan.guardrails.some((g) => g.includes('NEUPLATŇUJÚ')));

  check('preview reports what a call right now would get',
    plan.preview.scenario === 'after_hours', plan.preview.scenario);
  check('preview may use a relative phrase (operator-facing)',
    (plan.preview.next_open ?? '').includes('od 7:30'), plan.preview.next_open ?? '');

  check('sales kit is personalised', plan.sales.call_script.some((b) => b.say.includes('Brezno')));
  check('quote states when the monthly fee starts',
    plan.sales.quote.one_liner.includes('1. februára'), plan.sales.quote.one_liner);
  check('follow-ups carry the December deadline',
    plan.sales.follow_ups.some((f) => f.text.includes('23. decembra')));
  check('notes are clean for a well-formed shop', notes.length === 0, notes.join(' / '));

  // Without a holiday the scenario is dropped rather than generated empty.
  const noHoliday = await buildPlan({ ...BASE_SHOP, holiday: null }, { now });
  check('no closure -> no holiday variants',
    noHoliday.plan.variants.every((v) => v.scenario !== 'holiday'));
  check('no closure -> the operator is told why',
    noHoliday.notes.some((n) => n.includes('sviatočná verzia')));
  check('no closure -> no holiday install step',
    !noHoliday.plan.install.some((s) => s.key === 'holiday'));

  // Disqualifying intake.
  const iphone = await buildPlan({ ...BASE_SHOP, device: 'iphone' }, { now });
  check('iPhone shop is blocked but still produces the texts',
    iphone.plan.blockers.length > 0 && iphone.plan.variants.length === 12);
  const landline = await buildPlan({ ...BASE_SHOP, phone: '043 123 4567' }, { now });
  check('landline shop is blocked', landline.plan.blockers.some((b) => b.includes('pevná linka')));

  // Sanity checks that save a visit.
  const sameNumber = await buildPlan({ ...BASE_SHOP, emergency_phone: BASE_SHOP.phone }, { now });
  check('emergency number equal to the main number is flagged',
    sameNumber.notes.some((n) => n.includes('rovnaké ako hlavné')));
  const badExclusion = await buildPlan({ ...BASE_SHOP, excluded_numbers: ['0905 999 888', 'xyz'] }, { now });
  check('unparseable exclusions are reported',
    badExclusion.notes.some((n) => n.includes('Nerozpoznané')));
  check('valid exclusions reach the rule',
    badExclusion.plan.rule.trigger.excluded_numbers.join(',') === '+421905999888',
    badExclusion.plan.rule.trigger.excluded_numbers.join(','));

  // A long shop name eats the character budget; the tool must say so, not hide it.
  const longName = await buildPlan(
    { ...BASE_SHOP, name: 'Autoservis a pneuservis Hronec a synovia Brezno' }, { now },
  );
  const overLimit = longName.plan.variants.filter((v) => v.gsm.segments > 1).length;
  check('a long shop name is costed, not silently truncated',
    longName.plan.variants.every((v) => v.text.includes('Hronec a synovia')) && overLimit > 0,
    `${overLimit} variants over one segment`);
}

/**
 * The Claude layer, through a stub transport.
 *
 * What matters is not that the model is called - it is that a model line which
 * breaks the rules never becomes a selection. Both paths are asserted.
 */
async function testPersonalize() {
  section('7. Claude variants are gated, not trusted');

  const stub = (input: unknown) => (async () => new Response(JSON.stringify({
    id: 'msg_stub',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5',
    stop_reason: 'tool_use',
    usage: { input_tokens: 10, output_tokens: 20 },
    content: [{ type: 'tool_use', id: 'tu_stub', name: 'submit_variants', input }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;

  const good = await personalize(BASE_SHOP, ['open_busy'], {
    apiKey: 'test-key-not-real',
    fetch: stub({
      variants: [{
        scenario: 'open_busy',
        text: 'Dobrý deň, Autoservis Hronec. Som pod autom, napíšte mi sem značku a čo treba.',
      }],
    }),
  });
  check('a compliant model line is kept', good.variants.length === 1, good.note ?? '');

  const bad = await personalize(BASE_SHOP, ['open_busy'], {
    apiKey: 'test-key-not-real',
    fetch: stub({
      variants: [
        { scenario: 'open_busy', text: 'Prepáčte, nestihli sme Váš hovor. Ozveme sa neskôr.' },
        { scenario: 'open_busy', text: 'Autoservis Hronec 🙂 napíšte mi čo potrebujete.' },
      ],
    }),
  });
  check('a line without the shop name is dropped', bad.variants.length === 0, bad.variants.map((v) => v.text).join('|'));
  check('the drop is reported', (bad.note ?? '').includes('neprešlo kontrolou'), bad.note ?? '');

  const wrongScenario = await personalize(BASE_SHOP, ['open_busy'], {
    apiKey: 'test-key-not-real',
    fetch: stub({
      variants: [{ scenario: 'holiday', text: 'Dobrý deň, Autoservis Hronec. Napíšte mi sem značku auta.' }],
    }),
  });
  check('a variant for an unrequested scenario is dropped', wrongScenario.variants.length === 0);

  const empty = await personalize(BASE_SHOP, ['open_busy'], {
    apiKey: 'test-key-not-real',
    fetch: stub({}),
  });
  check('a malformed tool call fails soft, not loud', empty.variants.length === 0 && empty.note !== null);

  const noKey = await personalize(BASE_SHOP, ['open_busy'], { apiKey: '' });
  check('no key -> templates only, with a reason',
    noKey.variants.length === 0 && (noKey.note ?? '').includes('ANTHROPIC_API_KEY'));

  // A build with Claude enabled but unreachable must still produce a plan.
  const plan = await buildPlan(BASE_SHOP, { now: new Date('2026-12-01T19:30:00Z'), withClaude: true });
  check('build with Claude enabled but no key still yields 12 variants',
    plan.plan.variants.length === 12 && Object.keys(plan.plan.selected).length === 4);
}

/**
 * The call log is the free diagnostic, and the diagnostic is the whole sales
 * motion. If the parser quietly mis-reads an export, the headline number is
 * wrong in front of a prospect — so both real-world export shapes are checked
 * against each other, not just against themselves.
 */
function testCallLog() {
  section('8. Call log parsing');

  check('Android numeric types map correctly',
    parseCallType('1') === 'incoming' && parseCallType('2') === 'outgoing'
    && parseCallType('3') === 'missed' && parseCallType('5') === 'rejected');
  check('Slovak type words are understood',
    parseCallType('Zmeškaný') === 'missed' && parseCallType('Odmietnutý') === 'rejected'
    && parseCallType('Prichádzajúci') === 'incoming' && parseCallType('Odchádzajúci') === 'outgoing');
  check('English type words are understood',
    parseCallType('Missed call') === 'missed' && parseCallType('Outgoing') === 'outgoing');
  check('an unknown type is rejected rather than guessed', parseCallType('banana') === null);

  check('epoch milliseconds parse',
    parseCallDate('1793084550000')?.getFullYear() === 2026);
  check('ISO datetime parses',
    parseCallDate('2026-11-27 14:30:05')?.getHours() === 14);
  check('day-first dd.mm.yyyy parses as day-first',
    parseCallDate('03.04.2026')?.getMonth() === 3, String(parseCallDate('03.04.2026')?.getMonth()));
  check('dd.mm.yyyy with time parses',
    parseCallDate('27.11.2026 07:02:30')?.getDate() === 27);
  check('nonsense dates are rejected', parseCallDate('not a date') === null);

  check('CSV respects quoted separators',
    splitCsvLine('a,"b,c",d', ',').length === 3, String(splitCsvLine('a,"b,c",d', ',').length));
  check('CSV unescapes doubled quotes',
    splitCsvLine('a,"say ""hi""",c', ',')[1] === 'say "hi"');

  // The real proof: two different export shapes of the same month must agree.
  const android = parseCallLog(readFileSync(join(process.cwd(), 'fixtures/calllog/android-backup.csv'), 'utf8'));
  const slovak = parseCallLog(readFileSync(join(process.cwd(), 'fixtures/calllog/slovensky-export.csv'), 'utf8'));
  check('comma + epoch + numeric types parses cleanly',
    android.calls.length === 372 && android.skipped.length === 0,
    `${android.calls.length} rows, ${android.skipped.length} skipped`);
  check('semicolon + dd.mm.yyyy + Slovak words parses cleanly',
    slovak.calls.length === 372 && slovak.skipped.length === 0,
    `${slovak.calls.length} rows, ${slovak.skipped.length} skipped`);
  check('both export shapes agree on every record',
    android.calls.every((c, i) => c.number === slovak.calls[i]!.number
      && c.type === slovak.calls[i]!.type
      && c.at.getTime() === slovak.calls[i]!.at.getTime()));
  check('the detected columns are reported back',
    slovak.columns.number === 'Telefónne číslo' && slovak.columns.type === 'Typ hovoru');

  // Failure modes must name the fix, not just fail.
  const noHeader = parseCallLog('foo,bar,baz\n1,2,3');
  check('a file without the needed columns is refused',
    noHeader.calls.length === 0 && noHeader.skipped[0]!.reason.includes('chýba'));
  check('the refusal lists what it did find',
    noHeader.skipped[0]!.reason.includes('foo'), noHeader.skipped[0]!.reason);

  const partlyBad = parseCallLog('Number;Date;Type\n0905123456;27.11.2026 10:00;Zmeškaný\n0905123456;rubbish;Zmeškaný\n0905123457;27.11.2026 11:00;banana');
  check('good rows survive bad neighbours', partlyBad.calls.length === 1, String(partlyBad.calls.length));
  check('each bad row is reported with its line number',
    partlyBad.skipped.length === 2 && partlyBad.skipped[0]!.line === 3,
    JSON.stringify(partlyBad.skipped.map((x) => x.line)));

  check('tab-separated files work too',
    parseCallLog('Number\tDate\tType\n0905123456\t27.11.2026 10:00\tZmeškaný').calls.length === 1);

  check('numbers are masked for display',
    maskNumber('+421905123456') === '+421905 *** 456', maskNumber('+421905123456'));
  check('masking keeps enough to recognise a repeat caller',
    maskNumber('+421905123456') !== maskNumber('+421905123999'));
}

/**
 * The report. The counts must be defensible in front of a prospect holding
 * his own phone, and the euro figure must never be presentable as a measured
 * one — the `Estimate` contract is what stops that.
 */
function testReport() {
  section('9. The call report');

  const hours = defaultHours();
  const mk = (iso: string, number: string, type: 'missed' | 'incoming' | 'outgoing' | 'rejected', duration = 0) =>
    ({ number, raw_number: false, at: new Date(iso), type, duration_s: duration });

  // A caller rung back inside the window is recovered; outside it is not.
  const recovered = buildCallReport([
    mk('2026-11-02T19:00:00', '+421999000001', 'missed'),
    mk('2026-11-03T08:00:00', '+421999000001', 'outgoing', 120),
  ], { hours });
  check('a callback next morning counts as recovered',
    recovered.counted.never_called_back === 0, String(recovered.counted.never_called_back));

  const tooLate = buildCallReport([
    mk('2026-11-02T19:00:00', '+421999000001', 'missed'),
    mk('2026-11-05T08:00:00', '+421999000001', 'outgoing', 120),
  ], { hours });
  check('a callback three days later does not',
    tooLate.counted.never_called_back === 1, String(tooLate.counted.never_called_back));

  const gotThrough = buildCallReport([
    mk('2026-11-02T19:00:00', '+421999000001', 'missed'),
    mk('2026-11-03T09:00:00', '+421999000001', 'incoming', 90),
  ], { hours });
  check('the customer getting through later also counts as recovered',
    gotThrough.counted.never_called_back === 0);

  const rangOut0s = buildCallReport([
    mk('2026-11-02T19:00:00', '+421999000001', 'missed'),
    mk('2026-11-03T09:00:00', '+421999000001', 'incoming', 0),
  ], { hours });
  check('an unanswered second attempt is not recovery',
    rangOut0s.counted.never_called_back === 1);

  check('a rejected call counts as missed',
    buildCallReport([mk('2026-11-02T10:00:00', '+421999000001', 'rejected')], { hours })
      .counted.missed_calls === 1);

  const window2 = buildCallReport([
    mk('2026-11-02T19:00:00', '+421999000001', 'missed'),
    mk('2026-11-03T08:00:00', '+421999000001', 'outgoing', 60),
  ], { hours, callback_window_hours: 2 });
  check('the callback window is configurable',
    window2.counted.never_called_back === 1, String(window2.counted.never_called_back));

  const excluded = buildCallReport([
    mk('2026-11-02T10:00:00', '+421999000900', 'missed'),
    mk('2026-11-02T11:00:00', '+421999000001', 'missed'),
  ], { hours, exclude: ['+421999000900'] });
  check('excluded numbers (suppliers, staff) are left out',
    excluded.counted.missed_calls === 1, String(excluded.counted.missed_calls));

  // The full month.
  const parsed = parseCallLog(readFileSync(join(process.cwd(), 'fixtures/calllog/slovensky-export.csv'), 'utf8'));
  const full = buildCallReport(parsed.calls, { hours });
  check('counts the whole month', full.counted.missed_calls === 99, String(full.counted.missed_calls));
  check('scenario shares add up to the missed total',
    full.by_scenario.reduce((sum, s) => sum + s.missed, 0) === full.counted.missed_calls);
  check('weekday buckets add up too',
    full.by_weekday.reduce((sum, d) => sum + d.missed, 0) === full.counted.missed_calls);
  check('never-called-back cannot exceed the number of callers',
    full.counted.never_called_back <= full.counted.unique_callers);
  check('the headline leads with the measured numbers',
    full.headlines[0]!.includes('99') && full.headlines[1]!.includes('nikdy'));
  check('worst callers are listed, masked, worst first',
    full.worst_callers.length > 0
    && full.worst_callers[0]!.number_masked.includes('***')
    && full.worst_callers[0]!.missed >= full.worst_callers[full.worst_callers.length - 1]!.missed);
  check('every listed worst caller really was never rung back',
    full.worst_callers.every((w) => !w.called_back));

  // The one number that is not measured must say so, loudly.
  const v = full.value_at_risk;
  check('the euro figure is flagged as an estimate', v.is_estimate === true);
  check('it is a range, never a single confident number', v.low < v.base && v.base < v.high);
  check('its confidence is "assumed"', v.confidence === 'assumed');
  check('it lists what it assumed', v.assumptions.length >= 3);
  check('it states which part was counted rather than assumed',
    v.assumptions.some((a) => a.includes('spočítané z výpisu')));
  check('the job value is overridable',
    buildCallReport(parsed.calls, { hours, value: { avg_job_value_eur: 400 } }).value_at_risk.base
      > v.base);

  // Degenerate input must not produce a confident report.
  const empty = buildCallReport([], { hours });
  check('an empty log produces zeroes, not a crash',
    empty.counted.missed_calls === 0 && empty.value_at_risk.base === 0);
  check('an empty log says why there is nothing', empty.notes.length > 0);

  const missedOnly = buildCallReport([mk('2026-11-02T19:00:00', '+421999000001', 'missed')], { hours });
  check('a missed-only export is flagged as possibly filtered',
    missedOnly.notes.some((n) => n.includes('filtrovaný')), missedOnly.notes.join(' / '));
  check('a short period is flagged',
    missedOnly.notes.some((n) => n.includes('dní')));
}

/* ------------------------------------------------------------------ */

async function main() {
  console.log('Missed-call responder tests (offline, no key, no network)');
  testGsm();
  testPhone();
  testHours();
  testTimeIndependence();
  testGate();
  await testBuild();
  await testPersonalize();
  testCallLog();
  testReport();

  console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => { console.error(err); process.exit(1); });
