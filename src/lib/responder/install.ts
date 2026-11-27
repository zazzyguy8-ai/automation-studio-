import type { InstallStep, RuleSpec, Scenario, ShopInput } from './types';
import { measure, toPlain } from './gsm';
import { windowLabel } from './templates';

/**
 * The install, written as steps with tests, because two of them silently kill
 * the rule weeks after you have been paid.
 *
 * Android aggressively suspends background apps. An automation app that is not
 * exempt from battery optimisation keeps working for a few days - long enough
 * for the install to look successful and for you to leave - and then stops.
 * The owner does not notice it stopped; they notice that "that thing you set
 * up never worked", three weeks later, to everyone in a small town who will
 * listen. Same for notification access, which some launchers revoke on update.
 *
 * So those two steps are marked critical, each step carries its own test, and
 * the handover is a three-day soak rather than a single successful text.
 */

export function installSteps(shop: ShopInput): InstallStep[] {
  const steps: InstallStep[] = [
    {
      key: 'app',
      title: 'Nainštaluj automatizačnú aplikáciu na firemný telefón',
      detail:
        'Na telefón, v ktorom je SIM s firemným číslom. Nie na tvoj telefón, nie na tablet — '
        + 'SMS musí odísť z čísla, na ktoré zákazník volal.',
      why: 'Akýkoľvek iný telefón pošle SMS z iného čísla a zákazník ju prečíta ako spam.',
      test: { how: 'Otvor aplikáciu a skontroluj, že vidí SIM s firemným číslom.', expect: 'Aplikácia beží a číslo súhlasí.' },
      critical: true,
    },
    {
      key: 'permissions',
      title: 'Povol prístup k notifikáciám, telefónu, kontaktom a SMS',
      detail: 'Všetky štyri. Pri prvom spustení aplikácia vypýta každé zvlášť.',
      why: 'Bez prístupu k hovorom nezistí zmeškaný hovor, bez SMS ho nemá ako poslať.',
      test: { how: 'V nastaveniach telefónu prejdi oprávnenia aplikácie po jednom.', expect: 'Všetky štyri povolené.' },
      critical: true,
    },
    {
      key: 'battery',
      title: 'Vypni optimalizáciu batérie pre túto aplikáciu',
      detail:
        'Nastavenia → Batéria → Optimalizácia batérie → aplikácia → Neoptimalizovať. '
        + 'Na Xiaomi/Huawei/Samsung navyše zapni "Autostart" a "Žiadne obmedzenia na pozadí".',
      why:
        'TOTO je krok, na ktorom to padá. Android aplikáciu po pár dňoch uspí. Rule prestane '
        + 'fungovať, majiteľ si to nevšimne hneď — všimne si to až ako "to čo si nastavil nefunguje".',
      test: { how: 'Nechaj telefón 12 hodín nepoužitý, potom naň zavolaj a nezdvihni.', expect: 'SMS odíde aj po dlhej nečinnosti.' },
      critical: true,
    },
    {
      key: 'rule',
      title: 'Vytvor pravidlo: zmeškaný hovor → pauza → SMS',
      detail:
        `Trigger: zmeškaný hovor (vrátane odmietnutého). Akcia 1: počkaj ${shop.delay_seconds} s. `
        + 'Akcia 2: pošli SMS na číslo volajúceho, text podľa scenára nižšie.',
      why:
        `Pauza ${shop.delay_seconds} s je tam preto, aby SMS neodišla v momente, keď majiteľ `
        + 'volajúcemu práve volá naspäť. Dve správy naraz vyzerajú ako porucha.',
      test: { how: 'Zavolaj z iného telefónu a nezdvihni.', expect: `SMS príde do ${shop.delay_seconds + 15} s, z firemného čísla.` },
      critical: false,
    },
    {
      key: 'exclusions',
      title: 'Vylúč čísla, ktoré nesmú dostať automatickú SMS',
      detail:
        'Vlastné čísla majiteľa a zamestnancov, dodávatelia, účtovníčka. '
        + (shop.excluded_numbers.length > 0
          ? `Zadané: ${shop.excluded_numbers.join(', ')}.`
          : 'Zatiaľ nie je zadané žiadne — spýtaj sa majiteľa pri inštalácii.'),
      why:
        'Dodávateľ, ktorý dostane "napíšte mi čo potrebujete" pri treťom nezdvihnutom hovore, '
        + 'si bude myslieť, že ho servis odpaľuje automatom.',
      test: { how: 'Zavolaj z vylúčeného čísla a nezdvihni.', expect: 'Žiadna SMS neodíde.' },
      critical: false,
    },
    {
      key: 'once',
      title: 'Nastav limit: jedna SMS na číslo za 24 hodín',
      detail: 'Aj keď ten istý človek zavolá päťkrát.',
      why:
        'Zákazník, ktorý zavolá trikrát za sebou a dostane tri rovnaké SMS, prestane veriť, '
        + 'že na druhej strane je človek.',
      test: { how: 'Zavolaj dvakrát za sebou a nezdvihni ani raz.', expect: 'Príde presne jedna SMS.' },
      critical: false,
    },
    {
      key: 'private',
      title: 'Vypni odpovedanie na skryté a zahraničné čísla',
      detail: 'Skryté číslo nemá kam odpovedať. Zahraničné čísla stoja viac a bývajú to roboti.',
      why: 'SMS na skryté číslo buď zlyhá, alebo odíde niekam, kde to nikto nečaká.',
      test: { how: 'Ak sa dá, zavolaj so skrytým číslom.', expect: 'Žiadna SMS, žiadna chyba v logu.' },
      critical: false,
    },
    {
      key: 'soak',
      title: 'Trojdňový test pred odovzdaním',
      detail:
        'Tri dni nechaj bežať a over tri scenáre: počas otváracích hodín, po zatvorení a vo '
        + 'víkendový deň. Každý raz, z iného telefónu.',
      why:
        'Jedna úspešná SMS pri inštalácii nedokazuje nič — presne tak sa chová aj pravidlo, '
        + 'ktoré Android o dva dni uspí. Tri dni sú minimum, ktoré to odhalí.',
      test: { how: 'Zapíš si čas každej skúšky a kedy SMS prišla.', expect: 'Tri z troch, všetky do minúty.' },
      critical: true,
    },
  ];

  if (shop.holiday) {
    steps.push({
      key: 'holiday',
      title: 'Naplánuj prepnutie na sviatočný text',
      detail:
        `Od ${shop.holiday.from} do ${shop.holiday.to} musí platiť sviatočná verzia, `
        + `od ${shop.holiday.reopen_on} opäť bežná.`,
      why:
        'Sviatočná správa je celý decembrový argument. Text, ktorý 27. decembra tvrdí '
        + '"otvárame zajtra od 7:30", ten argument zabije.',
      test: { how: 'Nastav v telefóne dátum v rámci dovolenky a zavolaj.', expect: 'Príde sviatočná verzia, nie bežná.' },
      critical: true,
    });
  }

  return steps;
}

/**
 * Vendor-neutral description of the rule.
 *
 * Deliberately not an export format for one particular app. Automation apps
 * come and go, their import formats break between versions, and the thing that
 * has to survive is what the rule DOES - so this is the spec you re-enter by
 * hand in whichever app the shop's phone can run, and the thing you diff
 * against when a client says it stopped working.
 */
export function ruleSpec(
  shop: ShopInput,
  phoneE164: string,
  selected: Array<{ scenario: Scenario; text: string }>,
): RuleSpec {
  return {
    version: 1,
    shop: { name: shop.name, phone_e164: phoneE164, city: shop.city },
    device: { platform: 'android' },
    trigger: {
      type: 'missed_call',
      // A rejected call is still a customer who wanted something.
      include_rejected: true,
      include_private_numbers: false,
      excluded_numbers: shop.excluded_numbers,
    },
    delay_seconds: shop.delay_seconds,
    messages: selected.map((m) => ({
      scenario: m.scenario,
      when: windowLabel(m.scenario, shop),
      text: m.text,
      segments: measure(toPlain(m.text)).segments,
    })),
    guards: {
      once_per_number_hours: 24,
      skip_known_contacts: false,
      skip_private_numbers: true,
      // SK and CZ only: an auto-reply to a foreign number costs more and is
      // almost always a robocall rather than a customer.
      allowed_prefixes: ['+421', '+420'],
    },
  };
}

/**
 * Operating rules that are not install steps.
 *
 * The quiet-hours one is a deliberate departure from template C in
 * `blueprint/templates.ts`, which says to queue overnight misses to 08:00.
 * That is right for outbound marketing and wrong here: the customer dialled
 * fifteen seconds ago and is sitting there with a dead phone call. Replying at
 * 21:40 is the entire value. Holding it to the morning hands the job to
 * whoever does reply.
 */
export function guardrails(shop: ShopInput): string[] {
  return [
    'SMS odchádza vždy z čísla, na ktoré zákazník volal. Nikdy z iného.',
    'Jedna SMS na jedno číslo za 24 hodín, aj pri opakovaných hovoroch.',
    'Žiadne SMS na skryté čísla a na čísla mimo +421/+420.',
    'Tiché hodiny sa NEUPLATŇUJÚ: zákazník volal pred pol minútou a čaká. '
      + 'Odpoveď o 21:40 je celá hodnota — odloženie do rána dá zákazku konkurencii.',
    `Pauza ${shop.delay_seconds} s pred odoslaním, aby SMS nekolidovala so spätným volaním.`,
    'Automat nikdy nesľubuje cenu ani termín. Len zbiera, čo zákazník potrebuje.',
    'Majiteľ vie pravidlo vypnúť jedným prepínačom a vie, kde ten prepínač je.',
  ];
}
