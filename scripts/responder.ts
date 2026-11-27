/**
 * Build a missed-call responder plan from the terminal.
 *
 *   npm run responder -- --demo
 *   npm run responder -- --name "Autoservis Hronec" --trade autoservis \
 *     --city Brezno --phone "0905 123 456" --device android \
 *     --holiday 2026-12-23:2027-01-03:2027-01-04
 *
 * Add --claude for model-written variants (needs ANTHROPIC_API_KEY), --json to
 * print the plan as JSON, and --rule to print only the rule spec you type into
 * the handset.
 */
import { buildPlan } from '@/lib/responder';
import {
  SCENARIO_LABELS, TONE_LABELS, TRADE_LABELS, TRADES,
  defaultHours, type ShopInput, type Trade,
} from '@/lib/responder';

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : null;
}
const has = (flag: string) => process.argv.includes(flag);

/** --holiday 2026-12-23:2027-01-03:2027-01-04 */
function parseHoliday(raw: string | null) {
  if (!raw) return null;
  const parts = raw.split(':');
  if (parts.length !== 3 || parts.some((p) => !/^\d{4}-\d{2}-\d{2}$/.test(p))) {
    console.error(`--holiday musí byť od:do:otvárame (napr. 2026-12-23:2027-01-03:2027-01-04), dostal som "${raw}"`);
    process.exit(1);
  }
  return { from: parts[0]!, to: parts[1]!, reopen_on: parts[2]! };
}

const DEMO: ShopInput = {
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
  excluded_numbers: ['0905 999 888'],
  delay_seconds: 30,
  build_fee_eur: 200,
  monthly_fee_eur: 120,
  monthly_starts_on: '2027-02-01',
};

function shopFromArgs(): ShopInput {
  const trade = (arg('--trade') ?? 'autoservis') as Trade;
  if (!TRADES.includes(trade)) {
    console.error(`--trade musí byť jedno z: ${TRADES.join(', ')}`);
    process.exit(1);
  }
  const name = arg('--name');
  const phone = arg('--phone');
  if (!name || !phone) {
    console.error('Chýba --name alebo --phone. Skús najprv: npm run responder -- --demo');
    process.exit(1);
  }
  return {
    name,
    trade,
    city: arg('--city') ?? '',
    phone,
    owner_first_name: arg('--owner'),
    device: (arg('--device') ?? 'unknown') as ShopInput['device'],
    hours: defaultHours(),
    holiday: parseHoliday(arg('--holiday')),
    callback_promise: arg('--callback') ?? 'do hodiny',
    emergency_phone: arg('--emergency'),
    link: arg('--link'),
    excluded_numbers: (arg('--exclude') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    delay_seconds: Number(arg('--delay') ?? 30),
    build_fee_eur: Number(arg('--build-fee') ?? 200),
    monthly_fee_eur: Number(arg('--monthly-fee') ?? 120),
    monthly_starts_on: arg('--monthly-from'),
  };
}

const bar = (s: string) => `\n${'─'.repeat(72)}\n${s}\n${'─'.repeat(72)}`;

async function main() {
  const shop = has('--demo') ? DEMO : shopFromArgs();
  const withClaude = has('--claude');

  console.log(`reasoning: ${withClaude ? (process.env.ANTHROPIC_API_KEY ? 'anthropic (+ šablóny)' : 'šablóny (chýba ANTHROPIC_API_KEY)') : 'šablóny'}`);

  const { plan, notes } = await buildPlan(shop, { withClaude });

  if (has('--json')) { console.log(JSON.stringify(plan, null, 2)); return; }
  if (has('--rule')) { console.log(JSON.stringify(plan.rule, null, 2)); return; }

  console.log(bar(`${plan.shop.name} — ${TRADE_LABELS[plan.shop.trade]}, ${plan.shop.city}`));
  console.log(`Číslo:    ${plan.phone_e164 || '(neplatné)'}`);
  console.log(`Ponuka:   ${plan.sales.quote.one_liner}`);

  if (plan.blockers.length > 0) {
    console.log('\n⛔ TOTO NEPREDÁVAJ, kým sa nevyrieši:');
    for (const b of plan.blockers) console.log(`   • ${b}`);
  }
  if (notes.length > 0) {
    console.log('\nPoznámky:');
    for (const n of notes) console.log(`   • ${n}`);
  }

  console.log(bar('SPRÁVY — vyber jednu na každý scenár'));
  const scenarios = [...new Set(plan.variants.map((v) => v.scenario))];
  for (const scenario of scenarios) {
    console.log(`\n### ${SCENARIO_LABELS[scenario]}`);
    for (const v of plan.variants.filter((x) => x.scenario === scenario)) {
      const send = v.recommended === 'text_gsm' ? v.text_gsm : v.text;
      const chosen = plan.selected[scenario] === send ? ' ★ predvolené' : '';
      const by = v.written_by === 'template' ? TONE_LABELS[v.tone] : `${TONE_LABELS[v.tone]} · ${v.written_by}`;
      console.log(`\n  [${by}]${chosen}`);
      console.log(`  s diakritikou : ${v.original.units} zn. = ${v.original.segments} SMS (${v.original.encoding})`);
      console.log(`  bez diakritiky: ${v.gsm.units} zn. = ${v.gsm.segments} SMS (${v.gsm.encoding})`);
      console.log(`  → ${send}`);
      if (v.problems.length > 0) for (const p of v.problems) console.log(`  ⚠ ${p}`);
      if (v.omitted.length > 0) console.log(`  vynechané: ${v.omitted.join('; ')}`);
    }
  }

  console.log(bar('INŠTALÁCIA NA TELEFÓN'));
  plan.install.forEach((s, i) => {
    console.log(`\n${i + 1}. ${s.title}${s.critical ? '   [KRITICKÉ]' : ''}`);
    console.log(`   ${s.detail}`);
    console.log(`   prečo: ${s.why}`);
    console.log(`   test:  ${s.test.how}`);
    console.log(`   čakaj: ${s.test.expect}`);
  });

  console.log(bar('PRAVIDLÁ PREVÁDZKY'));
  for (const g of plan.guardrails) console.log(`   • ${g}`);

  console.log(bar('TELEFONÁT'));
  for (const beat of plan.sales.call_script) {
    console.log(`\n${beat.beat}`);
    console.log(`   "${beat.say.replace(/\n/g, '\n    ')}"`);
  }

  console.log(bar('NÁMIETKY'));
  for (const o of plan.sales.objections) {
    console.log(`\n  — „${o.says}"`);
    console.log(`    ${o.answer.replace(/\n/g, '\n    ')}`);
  }

  console.log(bar('FOLLOW-UPY'));
  for (const f of plan.sales.follow_ups) {
    console.log(`\n  +${f.day} dni (${f.channel}):`);
    console.log(`  ${f.text}`);
  }

  console.log(bar('DEMO 90 s'));
  for (const s of plan.sales.demo_scenes) {
    console.log(`\n  ${s.t} — ${s.on_screen}`);
    console.log(`  "${s.say.replace(/\n/g, '\n   ')}"`);
  }

  console.log(`\n${'─'.repeat(72)}`);
  console.log('Pravidlo pre telefón:  npm run responder -- --demo --rule');
  console.log(`${'─'.repeat(72)}\n`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
