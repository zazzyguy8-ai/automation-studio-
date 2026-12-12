import {
  parsePack, parseNumber, convert, quantity, lookupUnit, formatQuantity,
} from '../src/domain/units.js';
import { eur, cents, scale, divide, formatEur, formatUnitPrice, percentOf, toEur } from '../src/domain/money.js';
import { describe, ok, equal, close, throws, report } from '../src/lib/expect.js';

describe('European and Anglo decimals');
equal(parseNumber('2,5'), 2.5, 'lone comma is a decimal separator');
equal(parseNumber('2.5'), 2.5, 'lone dot is a decimal separator');
equal(parseNumber('1.234,56'), 1234.56, 'dot groups with comma decimal');
equal(parseNumber('1,234.56'), 1234.56, 'comma groups with dot decimal');
equal(parseNumber('1.500'), 1500, 'a lone dot before three digits groups thousands');
equal(parseNumber('1,500'), 1500, 'a lone comma before three digits groups thousands');
equal(parseNumber('0,750'), 0.75, 'a leading zero means it really is a decimal');
equal(parseNumber('12'), 12, 'plain integer');
equal(parseNumber('abc'), null, 'non-numeric refused');
equal(parseNumber(''), null, 'empty refused');

describe('Central European units the rest of the market gets wrong');
equal(lookupUnit('dkg'), { kind: 'mass', factor: 10 }, 'dekagram is 10 g, not 1 and not 100');
equal(lookupUnit('dl'), { kind: 'volume', factor: 100 }, 'decilitre is 100 ml');
equal(lookupUnit('ks'), { kind: 'count' }, 'Slovak "ks" is a count');
equal(lookupUnit('stk'), { kind: 'count' }, 'German "Stk" is a count');
equal(lookupUnit('hlavka'), { kind: 'natural', natural: 'hlavka' }, 'a head is a natural unit');
equal(lookupUnit('hlávka'), { kind: 'natural', natural: 'hlavka' }, 'diacritics fold');
equal(lookupUnit('kartón'), { kind: 'packaging', word: 'karton' }, 'packaging recognised');
equal(lookupUnit('zorb'), { kind: 'unknown' }, 'nonsense is unknown, not a guess');

describe('Pack parsing');
const p1 = parsePack('5kg');
ok(p1.ok && p1.total.value === 5000 && p1.total.unit === 'g', '5kg is 5000 g');
const p2 = parsePack('6x800g');
ok(p2.ok && p2.total.value === 4800 && p2.packs === 6, '6x800g is 4800 g in 6 packs');
ok(p2.ok && p2.perPack.value === 800, 'and 800 g per pack');
const p3 = parsePack('2,5 l');
ok(p3.ok && p3.total.value === 2500 && p3.total.unit === 'ml', '2,5 l is 2500 ml');
const p4 = parsePack('case 6 x 1 kg');
ok(p4.ok && p4.total.value === 6000, 'packaging noun around a metric spec is ignored');
const p5 = parsePack('20 dkg');
ok(p5.ok && p5.total.value === 200, '20 dkg is 200 g');
const p6 = parsePack('12 ks');
ok(p6.ok && p6.total.value === 12 && p6.total.unit === 'ea', '12 ks is 12 units');
const p7 = parsePack('4 x 5 l kanister');
ok(p7.ok && p7.total.value === 20000, '4 x 5 l is 20 litres');
const p8 = parsePack('1 bunch');
ok(p8.ok && p8.total.unit === 'ea' && p8.total.natural === 'bunch', 'a bunch counts as a natural unit');
const p9 = parsePack('6 x 0,33 l');
ok(p9.ok && p9.total.value === 1980, '6 x 0,33 l is 1980 ml');

describe('Pack parsing refuses rather than guesses');
const r1 = parsePack('5');
ok(!r1.ok && r1.needs === 'unit', 'a bare number has no unit and is refused');
const r2 = parsePack('1 case');
ok(!r2.ok && r2.needs === 'weight', 'a case with no stated content is refused');
const r3 = parsePack('3 zorbs');
ok(!r3.ok && r3.needs === 'unit', 'an unrecognised unit is refused by name');
ok(!r3.ok && r3.reason.includes('zorb'), 'and the reason names the offending word');
const r4 = parsePack('1 l 500 g');
ok(!r4.ok && r4.needs === 'review', 'two different measures are an ambiguity, not a winner-takes-all');
const r5 = parsePack('');
ok(!r5.ok, 'empty is refused');
const r6 = parsePack('kg');
ok(!r6.ok, 'a unit with no amount is refused');
const r7 = parsePack('0 kg');
ok(!r7.ok, 'a zero pack is refused');

describe('Conversion refuses what it cannot prove');
const c1 = convert(quantity(100, 'ml'), 'g');
ok(!c1.ok && c1.needs === 'density', 'ml to g without a density is refused');
const c2 = convert(quantity(100, 'ml'), 'g', { densityGPerMl: 0.91 });
ok(c2.ok && c2.quantity.value === 91, 'olive oil: 100 ml is 91 g');
const c3 = convert(quantity(100, 'ml'), 'g', { densityGPerMl: 1.42 });
ok(c3.ok && c3.quantity.value === 142, 'honey: 100 ml is 142 g, not 100');
const c4 = convert(quantity(142, 'g'), 'ml', { densityGPerMl: 1.42 });
ok(c4.ok && c4.quantity.value === 100, 'and the conversion is reversible');
const c5 = convert(quantity(2, 'ea', 'bunch'), 'g');
ok(!c5.ok && c5.needs === 'unit_weight', 'bunches to grams without a stated weight is refused');
ok(!c5.ok && c5.reason.includes('one bunch'), 'and the refusal asks for the weight of one bunch');
const c6 = convert(quantity(2, 'ea', 'bunch'), 'g', { unitWeightG: 30 });
ok(c6.ok && c6.quantity.value === 60, '2 bunches at 30 g is 60 g');
const c7 = convert(quantity(100, 'ml'), 'g', { densityGPerMl: 0 });
ok(!c7.ok, 'a zero density is refused rather than producing zero grams');
const c8 = convert(quantity(100, 'ml'), 'g', { densityGPerMl: -1 });
ok(!c8.ok, 'a negative density is refused');
const c9 = convert(quantity(5, 'g'), 'g');
ok(c9.ok && c9.quantity.value === 5, 'same-unit conversion is identity');
const c10 = convert(quantity(3, 'ea'), 'ml', { unitWeightG: 50, densityGPerMl: 1.25 });
ok(c10.ok && c10.quantity.value === 120, 'count to volume chains through grams');

describe('Money arithmetic stays exact');
equal(eur(1), 1_000_000, 'one euro is a million micro');
equal(cents(1), 10_000, 'one cent is ten thousand micro');
equal(eur(12.34), 12_340_000, 'a price in euros');
// The case floats get wrong: a case price divided to per-gram, then
// multiplied back by the same number of grams.
const perGram = divide(eur(23.4), 5000);
const backToCase = scale(perGram, 5000);
equal(backToCase, eur(23.4), 'per-gram and back recovers the case price exactly');
const third = divide(eur(10), 3);
ok(Math.abs(scale(third, 3) - eur(10)) <= 2, 'thirds of ten euros rejoin within two micro');
equal(formatEur(eur(12.3)), 'EUR 12.30', 'two decimals always');
equal(formatEur(eur(-4.5)), '-EUR 4.50', 'negatives keep their sign');
equal(formatEur(999_995), 'EUR 1.00', 'a rounding carry moves into the whole part');
equal(formatUnitPrice(8_200), 'EUR 0.00820', 'a sub-cent per-gram price is not printed as zero');
equal(formatUnitPrice(eur(4.5)), 'EUR 4.50', 'an ordinary price prints ordinarily');
equal(percentOf(eur(32), eur(100)), 32, 'food cost percentage');
equal(percentOf(eur(32), 0), null, 'percentage of zero revenue is null, not Infinity');
throws(() => divide(eur(1), 0), 'division by zero throws rather than returning Infinity');
throws(() => eur(Number.NaN), 'NaN is refused at the boundary');
close(toEur(eur(7.77)), 7.77, 1e-9, 'round trip through euros');

describe('Formatting quantities');
equal(formatQuantity(quantity(1500, 'g')), '1.5 kg', 'grams scale up to kg');
equal(formatQuantity(quantity(250, 'g')), '250 g', 'small masses stay in g');
equal(formatQuantity(quantity(2500, 'ml')), '2.5 l', 'millilitres scale up to l');
equal(formatQuantity(quantity(3, 'ea', 'bunch')), '3 bunches', 'natural units pluralise properly');
equal(formatQuantity(quantity(2, 'ea', 'hlavka')), '2 hlavkas', 'an unknown natural unit still pluralises');
equal(formatQuantity(quantity(1, 'ea')), '1 unit', 'a single discrete item');

report('units');
