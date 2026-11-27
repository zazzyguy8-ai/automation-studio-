import { measure, toPlain } from './gsm';
import type { Scenario, ShopInput } from './types';

/**
 * What must be true before a text may be sent to a stranger.
 *
 * Same principle as `audit/gate.ts`: the checks are in code because a rule
 * that lives in a style guide gets skipped at 19:00 on the day of an install.
 * Each one here is a specific way the message fails in the real world, not a
 * preference:
 *
 *  - No shop name  -> an SMS from an unknown number that does not identify
 *    itself is deleted as spam, and the customer rings the next shop. This is
 *    the one that actually loses the job.
 *  - No ask        -> "Sorry we missed you" ends the conversation. The whole
 *    point is to get a reply with the job in it.
 *  - Over 2 parts  -> the owner reads "3 SMS" and cancels in month two.
 *  - Emoji         -> each one costs two UCS-2 units, drags the whole message
 *    out of GSM-7, and reads as marketing rather than the mechanic replying.
 *  - Placeholders  -> a literal "{name}" or "undefined" reaching a customer is
 *    the single most embarrassing failure available here.
 */

export interface GateInput {
  scenario: Scenario;
  text: string;
  shop: ShopInput;
}

/** Hard ceiling. Two parts is tolerable; three is a different product. */
const MAX_SEGMENTS = 2;

/**
 * Does the text name the shop?
 *
 * Compared on folded, case-insensitive text so "Autoservis Hronec" still
 * matches once diacritics are stripped for sending. Matching the raw strings
 * would fail exactly on the variant we recommend.
 */
function namesShop(text: string, shopName: string): boolean {
  const needle = toPlain(shopName).toLowerCase().replace(/\s+/g, ' ').trim();
  if (needle.length < 2) return false;
  return toPlain(text).toLowerCase().replace(/\s+/g, ' ').includes(needle);
}

/** An imperative that invites a written answer, or an actual question. */
function hasAsk(text: string): boolean {
  if (text.includes('?')) return true;
  return /\bnap[ií]šte\b|\bnapiste\b|\bnapis\b|\bpošlite\b|\bposlite\b/i.test(text);
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;

export function reviewText(input: GateInput): string[] {
  const { text, shop, scenario } = input;
  const problems: string[] = [];
  const trimmed = text.trim();

  if (trimmed === '') {
    return ['Správa je prázdna.'];
  }
  if (!namesShop(trimmed, shop.name)) {
    problems.push(
      `Správa nikde nepomenúva "${shop.name}". SMS z neznámeho čísla, ktoré nepovie kto je, `
      + 'zákazník zmaže — a zavolá ďalšiemu servisu.',
    );
  }
  if (!hasAsk(trimmed)) {
    problems.push(
      'Správa nič nežiada. Bez výzvy "napíšte mi…" sa konverzácia skončí a zákazka sa nezachytí.',
    );
  }

  const sending = measure(toPlain(trimmed));
  if (sending.segments > MAX_SEGMENTS) {
    problems.push(
      `Aj bez diakritiky má ${sending.units} znakov = ${sending.segments} SMS. `
      + `Maximum je ${MAX_SEGMENTS}. Skráť text alebo vynechaj odkaz.`,
    );
  }
  if (EMOJI.test(trimmed)) {
    problems.push('Správa obsahuje emoji. Zdvojnásobí cenu znaku a číta sa ako reklama, nie ako mechanik.');
  }
  if (/\{[^}]*\}|\bundefined\b|\bnull\b|\bNaN\b/.test(trimmed)) {
    problems.push('V texte zostal nedoplnený zástupný text (napr. "{meno}" alebo "undefined").');
  }
  if (scenario === 'holiday' && !shop.holiday) {
    problems.push('Sviatočná správa bez zadaného termínu dovolenky — nie je čo sľúbiť.');
  }
  if (/\bdo \d+ ?(min|minút|hodin)/i.test(trimmed) && shop.callback_promise.trim() === '') {
    problems.push('Správa sľubuje konkrétny čas, ktorý nebol zadaný.');
  }

  return problems;
}

/** Problems that make the whole shop un-installable, before any text. */
export function reviewShop(shop: ShopInput): string[] {
  const blockers: string[] = [];
  if (shop.device === 'iphone') {
    blockers.push(
      'Firemné číslo je na iPhone. iOS nedovolí aplikácii poslať SMS bez zásahu človeka, '
      + 'takže toto riešenie tam nefunguje. Nepredávaj to — ponúkni im januárovú verziu '
      + 'cez presmerovanie na druhé číslo.',
    );
  }
  if (shop.device === 'unknown') {
    blockers.push(
      'Nie je zistené, či je firemné číslo na Androide. Spýtaj sa pred ponukou — '
      + 'na iPhone to nefunguje a zistiť to na mieste je najhoršia možná chvíľa.',
    );
  }
  if (shop.hours.every((h) => h.open_min === null)) {
    blockers.push('Všetky dni sú zatvorené. Skontroluj otváracie hodiny.');
  }
  return blockers;
}
