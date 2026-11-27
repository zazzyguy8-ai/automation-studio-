import { slovakDate } from './hours';
import { TRADE_ASK, type SalesKit, type ShopInput } from './types';

/**
 * The call, the objections, the follow-ups and the demo — with this shop's
 * details already substituted.
 *
 * Generated rather than kept in a document for one reason: a script you have
 * to fill in by hand gets read off the screen with "[meno]" still in it. By
 * the tenth call of the morning the generic version is what gets said, and the
 * generic version is the one that does not work.
 *
 * The structure encodes two decisions that matter more than the wording:
 *
 *  1. The second beat is a question, then silence. The owner has to say the
 *     number of missed calls out loud. A number he says is his problem; a
 *     number we say is our sales pitch.
 *  2. The ask is a ten-minute visit, not a meeting. In a small town, standing
 *     in the workshop converts; "could we schedule a call" does not.
 */

function money(eur: number): string {
  return Number.isInteger(eur) ? `${eur} €` : `${eur.toFixed(2)} €`;
}

export function salesKit(shop: ShopInput): SalesKit {
  const who = shop.owner_first_name ? `pán ${shop.owner_first_name}` : 'dobrý deň';
  const ask = TRADE_ASK[shop.trade];
  const reopen = shop.holiday ? slovakDate(shop.holiday.reopen_on) : null;
  const closureStart = shop.holiday ? slovakDate(shop.holiday.from) : null;

  const monthlyLine = shop.monthly_starts_on
    ? `${money(shop.monthly_fee_eur)} mesačne až od ${slovakDate(shop.monthly_starts_on)}`
    : `${money(shop.monthly_fee_eur)} mesačne`;

  const call_script: Array<{ beat: string; say: string }> = [
    {
      beat: '1. Otvorenie — kto si a odkiaľ',
      say:
        `Dobrý deň, ${shop.owner_first_name ?? ''}${shop.owner_first_name ? '? ' : ''}`
        + `Tu [tvoje meno], som z ${shop.city}. Nebudem Vás zdržiavať, mám jednu otázku.`,
    },
    {
      beat: '2. Otázka — a potom mlč',
      say:
        'Teraz v sezóne — koľko hovorov Vám denne ujde, keď máte ruky v aute?'
        + '\n\n[ZMLKNI. Toto je najdôležitejších 15 sekúnd hovoru. Nech to číslo povie on.]',
    },
    {
      beat: '3. Čo to robí',
      say:
        `Presne to riešim. Nastavím Vám, že komukoľvek, komu sa nedovolá, odíde do pol minúty `
        + `SMS z Vášho čísla: "Teraz som pri aute, napíšte mi sem ${ask} a ozvem sa." `
        + 'On Vám odpíše, správa Vám príde do mobilu. Vy nerobíte nič — zostáva Vám Váš '
        + 'telefón, Vaše číslo, žiadne poplatky operátorovi navyše.',
    },
  ];

  if (reopen && closureStart) {
    call_script.push({
      beat: '4. Dôvod, prečo teraz (deadline, ktorý si nevymyslel ty)',
      say:
        `A pointa je december — od ${closureStart} máte zatvorené a ľudia Vám volať budú. `
        + `Keď to zapnem teraz, tie kontakty máte ${reopen} na stole namiesto stratené.`,
    });
  } else {
    call_script.push({
      beat: '4. Dôvod, prečo teraz',
      say:
        'A pointa je, že to beží aj vtedy, keď Vy nemôžete — po zatvorení, v sobotu, '
        + 'keď ste pod autom. Vtedy Vám volá najviac ľudí, ktorých nikdy neuvidíte.',
    });
  }

  call_script.push(
    {
      beat: '5. Cena — povedz ju sám, skôr než sa spýta',
      say: `${money(shop.build_fee_eur)} nastavenie, hotové do dvoch dní. A ${monthlyLine}.`
        + (shop.monthly_starts_on ? ' Nech to najprv vidíte fungovať.' : ''),
    },
    {
      beat: '6. Kvalifikácia — jedna otázka, bez ktorej to nepredávaj',
      say:
        'Máte na firemnom čísle Android alebo iPhone?'
        + '\n\n[iPhone = NEPREDÁVAJ. Povedz: "Pre iPhone mám inú verziu, ozvem sa v januári." '
        + 'Pevná linka ako hlavné číslo = to isté.]',
    },
    {
      beat: '7. Ask — nie schôdzka, návšteva',
      say: 'Môžem sa u Vás zajtra stavať na desať minút a ukázať Vám to naživo na mobile?',
    },
  );

  const objections: Array<{ says: string; answer: string }> = [
    {
      says: 'Nemám čas.',
      answer:
        'Chápem, preto volám teraz a nie v decembri. Desať minút, prídem ja k Vám. '
        + 'Zajtra ráno alebo vo štvrtok?',
    },
    {
      says: 'Koľko to stojí? (hneď v úvode)',
      answer:
        `${money(shop.build_fee_eur)} za nastavenie, ${monthlyLine}. Ale skôr než to — `
        + 'poviem Vám, čo to robí, aby ste nekupovali niečo, čo nepotrebujete.',
    },
    {
      says: 'A čo mi to prinesie?',
      answer:
        'Jedného zákazníka. Keď Vám tá SMS za mesiac zachytí jedného človeka, ktorý by inak '
        + `išiel o ulicu ďalej, zaplatila sa. Viac Vám nesľubujem — neviem, koľko Vám volá ľudí. `
        + 'To uvidíme z Vášho telefónu po prvom týždni.',
    },
    {
      says: 'Pošlite mi to mailom.',
      answer:
        'Pošlem, ale mail si neotvoríte — viem, ako to chodí. Pošlem Vám 90-sekundové video '
        + 'na WhatsApp, pozriete si to medzi autami. Aké číslo?'
        + '\n\n[Toto je výhra, nie prehra: máš mobil a dôvod na follow-up.]',
    },
    {
      says: 'Mám odkazovač / mám to u operátora.',
      answer:
        'Odkazovač povie, že máte zatvorené. Toto Vám prinesie meno, číslo a čo človek '
        + 'potrebuje. Rozdiel je, že na druhé sa dá odpovedať.',
    },
    {
      says: 'Nemám záujem.',
      answer:
        'Dobre, rešpektujem. Len aby som nevolal zbytočne — je to preto, že Vám hovory '
        + 'neujdú, alebo preto, že to riešite inak?'
        + '\n\n[Jedna otázka, potom koniec. Zapíš dôvod.]',
    },
  ];

  const deadlineLine = closureStart
    ? `Ak to má bežať cez sviatky, musím to nastaviť do ${closureStart}. Potom už len v januári. `
      + 'Mám Vás zapísať na december alebo na január?'
    : 'Mám Vás zapísať na tento týždeň, alebo to necháme na neskôr?';

  const follow_ups = [
    {
      day: 3,
      channel: 'WhatsApp / SMS',
      text:
        `Dobrý deň${shop.owner_first_name ? ` ${shop.owner_first_name}` : ''}, [tvoje meno] z ${shop.city} — `
        + 'posielal som Vám to video o zmeškaných hovoroch. Stihli ste sa pozrieť? '
        + "Ak áno a nie je to pre Vás, napíšte len „nie“, neurazím sa.",
    },
    {
      day: 7,
      channel: 'WhatsApp / SMS',
      text:
        `${shop.owner_first_name ? `${shop.owner_first_name}, ` : ''}ešte raz a potom Vás nechám na pokoji. `
        + deadlineLine,
    },
  ];

  const demo_scenes = [
    {
      t: '0–10 s',
      on_screen: 'Dva telefóny na stole, oba viditeľné',
      say: 'Toto je to, čo sa deje, keď Vám niekto zavolá a Vy máte ruky v aute.',
    },
    {
      t: '10–35 s',
      on_screen: `Volanie z druhého telefónu na ${shop.name}. Nezdvihne sa. Ticho.`,
      say: 'Nezdvihnem. A teraz nič nerobím — pozerajte na ten druhý telefón.'
        + `\n\n[Po ~${shop.delay_seconds} s príde SMS. PREČÍTAJ JU NAHLAS.]`,
    },
    {
      t: '35–60 s',
      on_screen: 'Odpoveď z druhého telefónu, objaví sa v prvom',
      say:
        `Odpíšem mu ako zákazník: "${ask === TRADE_ASK.pneuservis ? '205/55 R16, zajtra ráno' : 'Octavia, treba prezuť gumy'}". `
        + 'A toto máte v mobile, aj keď ste boli pod autom.',
    },
  ];

  if (reopen && closureStart) {
    demo_scenes.push({
      t: '60–80 s',
      on_screen: 'Sviatočná verzia textu',
      say:
        `Od ${closureStart} máte zatvorené. Toto beží aj vtedy. ${reopen} si to otvoríte `
        + 'a máte zoznam ľudí, ktorí Vám volali.',
    });
  } else {
    demo_scenes.push({
      t: '60–80 s',
      on_screen: 'Verzia po zatváracích hodinách',
      say: 'A toto je po zatvorení. Vtedy Vám volá najviac ľudí, ktorých nikdy neuvidíte.',
    });
  }

  demo_scenes.push({
    t: '80–90 s',
    on_screen: 'Nič — len hlas',
    say: `Nastavenie ${money(shop.build_fee_eur)}, ${monthlyLine}. Napíšte mi, stavím sa.`,
  });

  return {
    call_script,
    objections,
    follow_ups,
    demo_scenes,
    quote: {
      build_fee_eur: shop.build_fee_eur,
      monthly_fee_eur: shop.monthly_fee_eur,
      monthly_starts_on: shop.monthly_starts_on,
      one_liner:
        `${money(shop.build_fee_eur)} nastavenie (hotové do dvoch dní) · ${monthlyLine}`,
    },
  };
}
