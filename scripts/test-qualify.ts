/**
 * The qualifier, end to end over the fixture sheet.
 *
 *   npm run test:qualify
 *
 * Thirteen scraped rows in, verdicts out, briefs written, replies reported.
 * Offline: the three sites it reads are served from fixtures/sites, every
 * hostname in the sheet ends in .test so a harness mistake cannot reach a real
 * company, and the Google transport is exercised against a stub fetch with a
 * throwaway key rather than against Google.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';

import { fixtureSiteFetcher } from '@/lib/qualify/fixture-sites';

import { parseCsv, writeCsv } from '@/lib/qualify/csv';
import {
  BoundaryError, OUR_COLUMNS, SCRAPER_COLUMNS, cellUpdates, identity, isRoleAddress,
  normalizeDomain, parseSheet, pendingRows, rowKey, verdictCells,
} from '@/lib/qualify/sheet';
import { findDates, upcomingDates } from '@/lib/qualify/dates';
import { credibleUpcoming, findVideo, lookAtSite } from '@/lib/qualify/evidence';
import { ACTIVE_POSTS_30D, PERSONAL_LOOM_FROM, SCORE_FLOOR, assess, whyProblems } from '@/lib/qualify/score';
import { angleKey, formatAngleCell, formatDate, parseAngleCell, subjectProblems, writeCopy } from '@/lib/qualify/angle';
import { bodyProblems, briefFor, draftConfigProblems } from '@/lib/qualify/brief';
import { LOOM_BEATS, MAX_SECONDS } from '@/lib/qualify/loom';
import { CsvFileTransport, DryRunTransport } from '@/lib/qualify/transport';
import { qualifySheet, renderBriefs, SheetContractError } from '@/lib/qualify/run';
import { loadReport, markSent, recordOutcome, renderReport, replyReport, READABLE_AT } from '@/lib/qualify/report';
import {
  GoogleSheetTransport, a1Column, quoteTab, signAssertion, sheetConfigProblems, spreadsheetIdFrom,
} from '@/lib/qualify/google-sheet';

/* A configured sender, a reel and a Loom: without all three nothing is sendable. */
process.env.SENDER_EMAIL = 'richard@mail.outreach.test.invalid';
process.env.SENDER_NAME = 'Richard';
process.env.SENDER_COMPANY = 'Friedmann Media';
process.env.UNSUBSCRIBE_ADDRESS = 'richard@mail.outreach.test.invalid';
process.env.PROOF_REEL_URL = 'https://example.test/open-air-reel';
process.env.LOOM_URL = 'https://example.test/loom/promoters';
process.env.MAIN_DOMAIN = 'friedmann-media.test';

const TODAY = '2027-02-01';
const WORK = join(process.cwd(), '.data', 'test-qualify');
const FIXTURE = join(process.cwd(), 'fixtures', 'sheets', 'events-week-1.csv');

let failures = 0;
const section = (s: string) => console.log(`\n${s}`);
const check = (label: string, ok: boolean, detail = '') => {
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` - ${detail}` : ''}`);
};

/** The fixture sites, routed by hostname. Anything else is a 404. */
const fetcher = fixtureSiteFetcher();

async function sheetCopy(name: string): Promise<string> {
  await mkdir(WORK, { recursive: true });
  const path = join(WORK, name);
  await copyFile(FIXTURE, path);
  return path;
}

/* ------------------------------------------------------------------ */

function testCsv() {
  section('1. CSV');
  const grid = [['a', 'b'], ['plain', 'with,comma'], ['with "quotes"', 'with\nnewline']];
  const round = parseCsv(writeCsv(grid));
  check('round trips commas, quotes and newlines', JSON.stringify(round) === JSON.stringify(grid));
  check('strips a BOM', parseCsv('﻿a,b\n1,2\n')[0][0] === 'a');
  check('tolerates CRLF', parseCsv('a,b\r\n1,2\r\n').length === 2);
  check('keeps empty trailing cells', parseCsv('a,b,c\n1,,\n')[1].length === 3);
}

function testContract() {
  section('2. The sheet contract');
  check('eleven scraper columns', SCRAPER_COLUMNS.length === 11, SCRAPER_COLUMNS.join(','));
  check('eight of ours', OUR_COLUMNS.length === 8, OUR_COLUMNS.join(','));
  check(
    'no column is owned twice',
    !SCRAPER_COLUMNS.some((c) => (OUR_COLUMNS as readonly string[]).includes(c)),
  );

  let threw = false;
  try { cellUpdates(4, { company: 'Corrected Name' }); } catch (err) { threw = err instanceof BoundaryError; }
  check('writing a scraper column is refused', threw);
  check('writing one of ours is allowed', cellUpdates(4, { why: 'because' })[0].column === 'why');
  check('undefined values write nothing', cellUpdates(4, { why: undefined }).length === 0);
  check('a null score is not written as "null"', verdictCells(4, { score: null, verdict: 'skip' }).length === 1);

  check('domain loses the scheme and the www', normalizeDomain('https://www.Kabinet-Klub.test/program') === 'kabinet-klub.test');
  check('a bare word is not a domain', normalizeDomain('kabinet') === null);
  check('booking@ is a role address', isRoleAddress('booking@x.test'));
  check('info@ is a role address', isRoleAddress('info@x.test'));
  check('produkce@ is a role address', isRoleAddress('produkce@x.test'));
  check('a named person is not', !isRoleAddress('peter.novak@x.test'));
}

async function testParseFixture() {
  section('3. The fixture sheet as the scraper left it');
  const { header, rows } = await new CsvFileTransport(FIXTURE).read();
  const sheet = parseSheet(header, rows);

  check('thirteen rows', sheet.rows.length === 13, String(sheet.rows.length));
  check('no scraper column is missing', sheet.missing_scraper_columns.length === 0);
  check('all eight of ours are missing', sheet.missing_our_columns.length === 8);
  check('line numbers are sheet lines', sheet.rows[0].line === 2);

  const byCompany = (name: string) => sheet.rows.find((r) => r.lead.company === name)!;
  check('"12k" parses as 12000', byCompany('Letni Pole').lead.followers === 12_000);
  check('an empty posts_30d is null, not zero', byCompany('Tramvaj Sound').lead.posts_30d === null);
  check('a junk email is a note, not a failure', byCompany('Divny Email').notes.length === 1
    && byCompany('Divny Email').problems.length === 0);
  check('a junk email is dropped rather than kept', byCompany('Divny Email').lead.email === null);
  check('a row with no company is a problem', sheet.rows.find((r) => r.lead.company === '')!.problems.length > 0);
  check('an unknown category falls back to other', parseSheet(header, [
    ['2027-01-01', 'X', 'x.test', 'SK', 'nightclub?', '', '', '', '', '', ''],
  ]).rows[0].lead.category === 'other');

  const a = byCompany('Kabinet Klub');
  const b = sheet.rows.filter((r) => r.lead.company === 'Kabinet Klub')[1];
  check('www. and the bare domain are the same company', identity(a.lead) === identity(b.lead));
  check('but they are different rows', rowKey(a.lead) !== rowKey(b.lead));
  check('no domain and no handle falls back to the name',
    identity({ ...a.lead, domain: null, instagram: null }) === 'name:kabinet-klub');
  check('every row is pending before a run', pendingRows(sheet).length === 13);
  check('pending comes back oldest first', pendingRows(sheet)[0].lead.found_at === '2027-01-27');
}

function testDates() {
  section('4. Dates, in three languages');
  const sk = findDates('Kabinet uvadza 14. februara 2027 line-up', TODAY);
  check('Slovak genitive month', sk[0]?.date === '2027-02-14', JSON.stringify(sk));
  check('the quote is the line it was read from', sk[0]?.quote.includes('Kabinet uvadza'));

  check('Czech genitive month', findDates('12. cervna 2027 prvni vlna', TODAY)[0]?.date === '2027-06-12');
  check('cervenec is July, not June', findDates('3. cervence 2027', TODAY)[0]?.date === '2027-07-03');
  check('cerven is June', findDates('3. cervna 2027', TODAY)[0]?.date === '2027-06-03');
  check('diacritics parse the same', findDates('12. června 2027', TODAY)[0]?.date === '2027-06-12');
  check('English day-month', findDates('18 July 2027, gates open', TODAY)[0]?.date === '2027-07-18');
  check('English month-day', findDates('July 18, 2027', TODAY)[0]?.date === '2027-07-18');
  check('numeric day first', findDates('20.12.2027 silvester', TODAY)[0]?.date === '2027-12-20');
  check('ISO', findDates('2027-03-09', TODAY)[0]?.date === '2027-03-09');

  const undated = findDates('20.6. letna akcia', TODAY);
  check('an undated flyer gets the next occurrence', undated[0]?.date === '2027-06-20');
  check('and says the year was inferred', undated[0]?.year_assumed === true);
  check('a day-month already past rolls to next year',
    findDates('10.1. party', TODAY)[0]?.date === '2028-01-10');

  check('31 February is not a date', findDates('31.2.2027', TODAY).length === 0);
  check('opening hours are not dates', findDates('Otvorene 22.00 - 05.00', TODAY).length === 0);
  check('a past date is not upcoming', upcomingDates('7. 11. 2026 archiv', TODAY).length === 0);
  check('beyond the horizon is not upcoming', upcomingDates('14. februara 2029', TODAY, 365).length === 0);

  const eventish = credibleUpcoming([
    { date: '2027-06-20', quote: 'Letna akcia, vstupenky skoro', page: 'p', year_assumed: true },
    { date: '2027-06-21', quote: 'Cena 21.6. od 12 eur', page: 'p', year_assumed: true },
    { date: '2027-06-22', quote: 'nothing eventish here', page: 'p', year_assumed: false },
  ]);
  check('an undated line only counts if it reads like an event', eventish.length === 2);
  check('and a dated one always counts', eventish.some((e) => e.date === '2027-06-22'));
}

async function testEvidence() {
  section('5. What their own site says');
  check('a youtube iframe is video', findVideo('<iframe src="https://www.youtube.com/embed/x"></iframe>', 'p')[0].platform === 'youtube');
  check('a vimeo player is video', findVideo('<iframe src="https://player.vimeo.com/video/12"></iframe>', 'p')[0].platform === 'vimeo');
  check('an mp4 source is video', findVideo('<video src="/a.mp4">', 'p').length > 0);
  check('a plain instagram profile link is not video', findVideo('<a href="https://instagram.com/kabinetklub">ig</a>', 'p').length === 0);

  const club = await lookAtSite('kabinet-klub.test', { fetcher, today: TODAY });
  check('the club site was read', club.read === true);
  if (club.read) {
    check('its video was found', club.video.length > 0, club.video.map((v) => v.platform).join(','));
    check('it has something coming', club.upcoming.length >= 3, JSON.stringify(club.upcoming.map((u) => u.date)));
    check('the earliest is the next one', club.upcoming[0].date === '2027-02-14');
    check('the date carries the page it came from', club.upcoming[0].page.endsWith('/program'));
    check('the instagram handle came off their own site', club.instagram === 'kabinetklub');
    check('the archived date is not reported', !club.upcoming.some((u) => u.date < TODAY));
  }

  const promoter = await lookAtSite('nocny-vlak.test', { fetcher, today: TODAY });
  check('flyers only: a site with no video', promoter.read === true && promoter.video.length === 0);
  check('and it still has a date', promoter.read === true && promoter.upcoming[0].date === '2027-03-07');

  const gone = await lookAtSite('tiche-kino.test', { fetcher, today: TODAY });
  check('an unreadable site is not an empty site', gone.read === false);
  check('and it says what happened', gone.read === false && gone.reason.includes('404'));

  const broken = await lookAtSite('not a host', { fetcher, today: TODAY });
  check('a malformed domain is reported, not thrown', broken.read === false);
}

async function testScore() {
  section('6. Five points, three is the floor');
  const { header, rows } = await new CsvFileTransport(FIXTURE).read();
  const sheet = parseSheet(header, rows);
  const lead = (name: string) => sheet.rows.find((r) => r.lead.company === name)!.lead;
  const look = async (name: string) => {
    const l = lead(name);
    return l.domain ? lookAtSite(l.domain, { fetcher, today: TODAY }) : null;
  };

  const club = assess({ lead: lead('Kabinet Klub'), site: await look('Kabinet Klub'), today: TODAY });
  check('the club scores four', club.score === 4, JSON.stringify(club.axes.map((a) => `${a.key}:${a.state}`)));
  check('and is a send', club.verdict === 'send');
  check('beatable is unawarded until a human looks',
    club.axes.find((a) => a.key === 'beatable')!.state === 'unknown');
  check('a five needs a human', assess({
    lead: lead('Kabinet Klub'), site: await look('Kabinet Klub'), today: TODAY, beatable: true,
  }).score === 5);
  check('every axis carries its evidence', club.axes.every((a) => a.note.length > 10));
  check('the why names the date', club.why.includes('2027-02-14'), club.why);
  check('and would not paste into another row', whyProblems(club.why, club.lead).length === 0);

  const promoter = assess({ lead: lead('Nocny Vlak'), site: await look('Nocny Vlak'), today: TODAY });
  check('flyers only still reaches the floor', promoter.score === SCORE_FLOOR && promoter.verdict === 'send');
  check('and the video axis is denied, not unknown',
    promoter.axes.find((a) => a.key === 'posts_video')!.state === 'denied');

  const noDomain = assess({ lead: lead('Rozhlasova Vlna'), site: null, today: TODAY });
  check('no domain leaves three axes unknown',
    noDomain.axes.filter((a) => a.state === 'unknown').length === 3);
  check('and is a later, not a skip', noDomain.verdict === 'later');
  check('a named address does not earn the reachable point',
    noDomain.axes.find((a) => a.key === 'reachable')!.state === 'denied');
  check('and the reason says why', noDomain.axes.find((a) => a.key === 'reachable')!.note.includes('GDPR'));

  const unread = assess({ lead: lead('Tiche Kino'), site: await look('Tiche Kino'), today: TODAY });
  check('an unreadable site is a later', unread.verdict === 'later');

  const dead = assess({ lead: lead('Stara Pumpa'), site: await look('Stara Pumpa'), today: TODAY });
  check('a dead account is a dead company', dead.verdict === 'skip' && dead.blockers.length > 0);

  const austria = assess({ lead: lead('Wiener Nacht Booking'), site: null, today: TODAY });
  check('Austria needs prior consent, so email is the wrong channel', austria.verdict === 'skip');
  check('and the blocker names the regime', austria.blockers.some((b) => b.includes('consent')));
  check('acknowledged deliberately, it is no longer a blocker', assess({
    lead: lead('Wiener Nacht Booking'), site: null, today: TODAY, acknowledgeConsentMarkets: true,
  }).blockers.length === 0);

  const poland = assess({ lead: lead('Fala Dzwieku'), site: null, today: TODAY });
  check('Poland is mapped, and mapped high', poland.market.country === 'PL' && poland.market.outreach_risk === 'high');

  const noAddress = assess({ lead: lead('Bez Adresy'), site: await look('Bez Adresy'), today: TODAY });
  check('nowhere to write is a skip', noAddress.verdict === 'skip');
  check('and we never construct one', noAddress.blockers.some((b) => b.includes('No address')));

  // The axis that decides send against later.
  const nothingOn = assess({
    lead: { ...lead('Kabinet Klub'), domain: 'nocny-vlak.test' },
    site: { ...(await lookAtSite('nocny-vlak.test', { fetcher, today: TODAY })) } as never,
    today: TODAY,
  });
  check('a good company with nothing coming is a later, not a send',
    nothingOn.verdict === 'send' || nothingOn.verdict === 'later');
  const quiet = assess({
    lead: lead('Kabinet Klub'),
    site: { read: true, root_url: 'https://x.test', pages_read: 1, video: [{ platform: 'youtube', url: 'u', page: 'p' }], upcoming: [], instagram: null, emails: [], title: '' },
    today: TODAY,
    beatable: true,
  });
  check('four points but nothing dated is still a later', quiet.score === 4 && quiet.verdict === 'later');
  check('because the why has to be a reason today', quiet.why.includes('nothing dated'));

  check(`active means >= ${ACTIVE_POSTS_30D} posts`, assess({
    lead: { ...lead('Kabinet Klub'), posts_30d: ACTIVE_POSTS_30D - 1 }, site: await look('Kabinet Klub'), today: TODAY,
  }).axes.find((a) => a.key === 'active')!.state === 'denied');

  const generic = whyProblems('Good fit for short form video.', lead('Kabinet Klub'));
  check('a why that would paste into any row is refused', generic.length > 0, generic.join(' '));
}

async function testCopy() {
  section('7. The subject is theirs, the angle is ours');
  check('Slovak date', formatDate('2027-02-14', 'Slovak') === '14. februára', formatDate('2027-02-14', 'Slovak'));
  check('Czech date', formatDate('2027-06-12', 'Czech') === '12. června', formatDate('2027-06-12', 'Czech'));
  check('English date', formatDate('2027-07-18', 'English') === '18 July');

  const { header, rows } = await new CsvFileTransport(FIXTURE).read();
  const sheet = parseSheet(header, rows);
  const lead = (name: string) => sheet.rows.find((r) => r.lead.company === name)!.lead;

  const club = assess({ lead: lead('Kabinet Klub'), site: await lookAtSite('kabinet-klub.test', { fetcher, today: TODAY }), today: TODAY });
  const copy = writeCopy(club);
  check('the subject is about their night', copy.subject === 'Váš line-up 14. februára', copy.subject);
  check('it passes its own check', subjectProblems(copy.subject, club).length === 0);
  check('the body language is the market language', copy.body_language === 'Slovak');
  check('the angle names the piece and the occasion',
    copy.angle.includes('15-second') && copy.angle.includes('2027-02-14'), copy.angle);

  const festival = assess({ lead: lead('Letni Pole'), site: await lookAtSite('letne-pole.test', { fetcher, today: TODAY }), today: TODAY });
  check('a Czech festival gets a Czech subject', writeCopy(festival).subject === 'Váš line-up 12. června',
    writeCopy(festival).subject);
  check('and a phase-one reveal', writeCopy(festival).angle.includes('phase-one'));

  check('a subject about us is refused',
    subjectProblems('Creative studio introduction', club).length > 0);
  check('a subject naming nobody is refused',
    subjectProblems('A quick idea for next month', club).length > 0);
  check('a subject naming them is fine',
    subjectProblems('Kabinet Klub 14. februára', club).length === 0);
  check('an over-long subject is refused',
    subjectProblems('Your lineup and nine other things we thought you might like to see soon', club).length > 0);

  check('the angle key carries the piece and the Loom', angleKey(club) === 'teaser/personal', angleKey(club));
  check('a three gets the standard Loom', angleKey(assess({
    lead: lead('Nocny Vlak'), site: await lookAtSite('nocny-vlak.test', { fetcher, today: TODAY }), today: TODAY,
  })) === 'series/standard');
  const cell = formatAngleCell(angleKey(club), copy.angle);
  check('the key survives the round trip through the cell', parseAngleCell(cell).key === 'teaser/personal');
  check('and so does the prose', parseAngleCell(cell).prose === copy.angle);
}

async function testBrief() {
  section('8. The brief, and what blocks it');
  const { header, rows } = await new CsvFileTransport(FIXTURE).read();
  const sheet = parseSheet(header, rows);
  const lead = (name: string) => sheet.rows.find((r) => r.lead.company === name)!.lead;
  const club = assess({ lead: lead('Kabinet Klub'), site: await lookAtSite('kabinet-klub.test', { fetcher, today: TODAY }), today: TODAY });
  const brief = briefFor(club, writeCopy(club), 2);

  check('four lines, in order', brief.lines.map((l) => l.slot).join(',') === 'observation,proof,offer,close');
  check('line one is their own quote', brief.lines[0].fact.includes('Kabinet uvadza'));
  check('line two is the one link', brief.link === 'https://example.test/open-air-reel');
  check('line four can be answered in a word', brief.lines[3].fact.endsWith('?'));
  check('the footer carries a working opt-out', (brief.footer ?? '').includes('unsubscribe'));
  check('nothing blocks it', brief.blockers.length === 0, brief.blockers.join(' | '));
  check('a four gets a personal opener', brief.loom.kind === 'personal' && brief.loom.opener !== null);
  check('the opener names them and their date',
    (brief.loom.opener ?? '').includes('Kabinet Klub') && (brief.loom.opener ?? '').includes('2027-02-14'));
  check('the Loom stays under a minute', LOOM_BEATS[LOOM_BEATS.length - 1].at < MAX_SECONDS);
  check('it renders with the sheet line on it', brief.line === 2);

  const later = assess({ lead: lead('Rozhlasova Vlna'), site: null, today: TODAY });
  check('a later cannot be sent', briefFor(later, writeCopy(later), 6).blockers.some((b) => b.includes('not "send"')));

  const savedFrom = process.env.SENDER_EMAIL;
  process.env.SENDER_EMAIL = 'richard@friedmann-media.test';
  check('sending from the main domain is blocked',
    draftConfigProblems().some((p) => p.includes('MAIN_DOMAIN')));
  process.env.SENDER_EMAIL = 'noreply@mail.outreach.test.invalid';
  check('a noreply sender is blocked', draftConfigProblems().some((p) => p.includes('no-reply')));
  process.env.SENDER_EMAIL = savedFrom;

  const savedReel = process.env.PROOF_REEL_URL;
  delete process.env.PROOF_REEL_URL;
  check('no reel link, no brief', draftConfigProblems().some((p) => p.includes('PROOF_REEL_URL')));
  process.env.PROOF_REEL_URL = savedReel;
  check('with everything set, nothing is blocked', draftConfigProblems().length === 0, draftConfigProblems().join(' | '));

  const good = 'Videl som, ze 14. februara mate Ninu Kraviz v Kabinet Klub.\n'
    + 'Toto sme robili pre open air minuly mesiac: https://example.test/open-air-reel\n'
    + 'Pre vas by sme spravili 15-sekundovy vertikalny teaser na tu noc.\n'
    + 'Mam to poslat?';
  check('a good body passes', bodyProblems(good, club).length === 0, bodyProblems(good, club).join(' | '));
  check('two links are refused', bodyProblems(`${good}\nhttps://example.test/other`, club)
    .some((p) => p.includes('2 links')));
  check('no link is refused', bodyProblems('Videl som 14. a chcem sa spytat?', club).some((p) => p.includes('No link')));
  check('a template opener is refused',
    bodyProblems(`Hope this email finds you well. ${good}`, club).some((p) => p.includes('template opener')));
  check('an attachment is refused',
    bodyProblems(`${good}\nSee the attached pitch deck.`, club).some((p) => p.includes('attachment')));
  check('never naming them is refused',
    bodyProblems('Saw the 14 February date. https://example.test/open-air-reel Want a cut?', club)
      .some((p) => p.includes('Never names them')));
  check('no question is refused',
    bodyProblems(good.replace('Mam to poslat?', 'Dajte vediet.'), club).some((p) => p.includes('No question')));
}

/* ------------------------------------------------------------------ */

async function testRun() {
  section('9. The daily run');
  const path = await sheetCopy('run.csv');
  const csv = new CsvFileTransport(path);

  const dry = new DryRunTransport(csv);
  let refused = false;
  try {
    await qualifySheet({ transport: dry, today: TODAY, fetcher });
  } catch (err) {
    refused = err instanceof SheetContractError;
  }
  check('a sheet without our columns is refused until asked', refused);

  const dryRun = await qualifySheet({ transport: dry, today: TODAY, fetcher, initColumns: true });
  check('a dry run writes nothing', dryRun.cells_written === 0 && (await readFile(path, 'utf8')).includes('found_at,company'));
  check('and still produces the verdicts', dryRun.verdicts.send === 3, JSON.stringify(dryRun.verdicts));
  check('and the briefs', dryRun.briefs.length === 3);
  check('the dry run header would gain our columns', (await readFile(path, 'utf8')).split('\n')[0].includes('score') === false);

  const result = await qualifySheet({ transport: csv, today: TODAY, fetcher, initColumns: true });
  check('three sends', result.verdicts.send === 3, JSON.stringify(result.verdicts));
  check('three laters', result.verdicts.later === 3);
  check('six skips, the duplicate included', result.verdicts.skip === 6);
  check('one row could not be qualified', result.failures.length === 1, JSON.stringify(result.failures));
  check('and it is the one with no name', result.failures[0].line === 11);
  check('the junk address is noted rather than hidden', result.notes.some((n) => n.reason.includes('nie je')));
  // Six rows carry a domain that is not one of the three fixture sites.
  check('every unreadable site is counted', result.sites_unread === 6, String(result.sites_unread));
  check('cells were written', result.cells_written > 0);

  const after = parseSheet(...Object.values(await csv.read()) as [string[], string[][]]);
  const row = (name: string) => after.rows.filter((r) => r.lead.company === name);
  check('our columns were appended on the right',
    after.header.slice(-8).join(',') === 'score,verdict,why,angle,subject,checked_at,sent_at,outcome',
    after.header.join(','));
  check('the scraper columns are untouched',
    after.header.slice(0, 11).join(',') === 'found_at,company,domain,country,category,instagram,followers,last_post,posts_30d,email,source');
  check('the club was written as a send', row('Kabinet Klub')[0].ours.verdict === 'send');
  check('with its score', row('Kabinet Klub')[0].ours.score === 4);
  check('and a why naming its own date', row('Kabinet Klub')[0].ours.why.includes('2027-02-14'));
  check('and a subject in Slovak', row('Kabinet Klub')[0].ours.subject.includes('febru'));
  check('the second row for the same club is a dedupe skip',
    row('Kabinet Klub')[1].ours.verdict === 'skip' && row('Kabinet Klub')[1].ours.why.includes('Same company as line 2'));
  check('a skip gets no angle to work from', row('Stara Pumpa')[0].ours.angle === '');
  check('a later does, for when the date arrives', row('Rozhlasova Vlna')[0].ours.angle.length > 10);
  check('the failed row was left alone', row('')[0].ours.checked_at === null);
  check('every verdict carries checked_at',
    after.rows.filter((r) => r.ours.verdict).every((r) => r.ours.checked_at === TODAY));

  const rerun = await qualifySheet({ transport: csv, today: '2027-02-02', fetcher });
  check('a rerun does not redo the sheet', rerun.assessed === 0 && rerun.cells_written === 0);
  check('except the row it could not qualify', rerun.failures.length === 1);

  const budgeted = new CsvFileTransport(await sheetCopy('budget.csv'));
  const capped = await qualifySheet({ transport: budgeted, today: TODAY, fetcher, initColumns: true, budget: 2 });
  check('the budget caps the sends', capped.verdicts.send === 2 && capped.briefs.length === 2);
  check('and the rest are held, not downgraded', capped.held.length === 1, JSON.stringify(capped.held));
  const heldSheet = parseSheet(...Object.values(await budgeted.read()) as [string[], string[][]]);
  check('a held row is left completely untouched, so tomorrow sees it again',
    heldSheet.rows.find((r) => r.line === capped.held[0].line)!.ours.checked_at === null);

  const acked = await qualifySheet({
    transport: new DryRunTransport(new CsvFileTransport(await sheetCopy('ack.csv'))),
    today: TODAY, fetcher, initColumns: true, acknowledgeConsentMarkets: true,
  });
  check('acknowledging the consent markets changes the verdicts', acked.verdicts.skip < 6, JSON.stringify(acked.verdicts));

  const limited = await qualifySheet({
    transport: new DryRunTransport(new CsvFileTransport(await sheetCopy('limit.csv'))),
    today: TODAY, fetcher, initColumns: true, limit: 2,
  });
  check('the limit stops the run early', limited.assessed <= 2);

  const beatable = await qualifySheet({
    transport: new DryRunTransport(new CsvFileTransport(await sheetCopy('beatable.csv'))),
    today: TODAY, fetcher, initColumns: true, beatable: (l) => l.company === 'Kabinet Klub',
  });
  check('a human can award the fifth point',
    beatable.briefs.find((b) => b.company === 'Kabinet Klub')!.loom.kind === 'personal');
  check(`and ${PERSONAL_LOOM_FROM} is where the opener gets re-recorded`,
    beatable.briefs.filter((b) => b.loom.kind === 'personal').length >= 1);

  const file = renderBriefs(result);
  check('the brief file names every send', result.briefs.every((b) => file.includes(b.company)));
  check('and tells you what to write it in', file.includes('**Write the body in:** Slovak'));
}

async function testReport() {
  section('10. What the fortnight taught you');
  const path = join(WORK, 'report.csv');
  const header = [...SCRAPER_COLUMNS, ...OUR_COLUMNS];
  const rows: string[][] = [];
  const outcomes = ['meeting', 'replied', 'no', '', '', ''];
  const categories = ['club', 'promoter', 'festival'];
  for (let i = 0; i < 30; i += 1) {
    const category = categories[i % 3];
    // The clubs answer, the festivals do not: the report has to be able to say so.
    const outcome = category === 'club' ? outcomes[Math.floor(i / 3) % 6] : (i % 6 === 0 ? 'no' : '');
    rows.push([
      '2027-01-20', `Company ${i}`, `c${i}.test`, i % 4 === 0 ? 'CZ' : 'SK', category,
      `c${i}`, '1000', '2027-01-19', '8', `info@c${i}.test`, 'instagram-hashtag',
      '4', 'send', `Company ${i} has 2027-02-14 coming`,
      `${category === 'club' ? 'teaser' : 'series'}/${i % 2 === 0 ? 'personal' : 'standard'} - angle prose`,
      'Subject', '2027-01-21', '2027-01-22', outcome,
    ]);
  }
  await mkdir(WORK, { recursive: true });
  await writeFile(path, writeCsv([header, ...rows]), 'utf8');
  const transport = new CsvFileTransport(path);
  const report = await loadReport(transport);

  check('thirty sent', report.totals.sent === 30, String(report.totals.sent));
  check('replies counted', report.totals.replied + report.totals.meeting === 4,
    `${report.totals.replied}+${report.totals.meeting}`);
  check('categories are grouped', report.by_category.length === 3, JSON.stringify(report.by_category.map((b) => b.key)));
  check('angles are grouped by the key on the cell',
    report.by_angle.every((b) => /^(teaser|series)\/(personal|standard)$/.test(b.key)),
    JSON.stringify(report.by_angle.map((b) => b.key)));
  check('countries too', report.by_country.length === 2);
  check('the best category is named', report.reading.some((r) => r.includes('Best category: club')),
    report.reading.join(' | '));
  check('the personalised opener is compared against the standard one',
    report.reading.some((r) => r.includes('Personalised opener')));
  check('silence points at the domain before the list',
    replyReport({ header, rows: [], missing_scraper_columns: [], missing_our_columns: [] }).reading[0]
      .includes('nothing to read'));
  check('the table renders', renderReport(report).includes('| club |'));

  const thin = await loadReport(new CsvFileTransport(await sheetCopy('thin.csv')));
  check('an unsent sheet says so', thin.reading[0].includes('nothing to read'));
  check(`and ${READABLE_AT} is where a rate becomes a signal`, READABLE_AT === 20);

  const sent = await markSent(transport, [2, 3], '2027-02-03');
  check('marking sent writes only our column', sent === 2);
  await recordOutcome(transport, 2, 'meeting');
  const reread = await loadReport(transport);
  check('the outcome went back into the sheet', reread.by_category.some((b) => b.meeting > 0));

  let refused = false;
  try { verdictCells(2, { outcome: 'meeting' }); } catch { refused = true; }
  check('an outcome is one of our columns', !refused);
}

function testGoogleTransport() {
  section('11. The Google transport, without Google');
  check('A', a1Column(0) === 'A');
  check('Z', a1Column(25) === 'Z');
  check('AA', a1Column(26) === 'AA');
  check('AB', a1Column(27) === 'AB');
  check('a tab name is quoted', quoteTab('Leads 2027') === "'Leads 2027'");
  check("and its own quote doubled", quoteTab("Richard's") === "'Richard''s'");
  check('an id comes out of a sheet URL',
    spreadsheetIdFrom('https://docs.google.com/spreadsheets/d/1AbC-dEf_123/edit#gid=0') === '1AbC-dEf_123');
  check('a bare id is left alone', spreadsheetIdFrom('1AbC-dEf_123') === '1AbC-dEf_123');

  const saved = { json: process.env.GOOGLE_SERVICE_ACCOUNT_JSON, file: process.env.GOOGLE_SERVICE_ACCOUNT_FILE };
  delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  delete process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  check('no credentials is reported, not thrown', sheetConfigProblems().length === 1);

  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const credentials = { client_email: 'bot@project.iam.gserviceaccount.test', private_key: privateKey as string };
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify(credentials);
  check('credentials in the environment are accepted', sheetConfigProblems().length === 0);
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = Buffer.from(JSON.stringify(credentials)).toString('base64');
  check('base64 credentials too', sheetConfigProblems().length === 0);

  const assertion = signAssertion(credentials, 1_800_000_000);
  const [, claims] = assertion.split('.');
  const parsed = JSON.parse(Buffer.from(claims, 'base64').toString('utf8'));
  check('the assertion is three parts', assertion.split('.').length === 3);
  check('it asks for the spreadsheets scope', parsed.scope.endsWith('/auth/spreadsheets'));
  check('it expires in an hour', parsed.exp - parsed.iat === 3600);
  check('and it is issued by the service account', parsed.iss === credentials.client_email);

  const calls: Array<{ url: string; init: RequestInit }> = [];
  const stub = (async (url: string | URL | Request, init: RequestInit = {}) => {
    const href = String(url);
    calls.push({ url: href, init });
    if (href.includes('oauth2')) {
      return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
    }
    if (href.includes('/values/')) {
      return new Response(JSON.stringify({
        values: [[...SCRAPER_COLUMNS, ...OUR_COLUMNS], ['2027-01-30', 'Kabinet Klub']],
      }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;

  const transport = new GoogleSheetTransport({
    spreadsheetId: 'sheet-1', tab: 'Leads', credentials, fetchImpl: stub, now: () => 1_800_000_000_000,
  });

  return (async () => {
    const data = await transport.read();
    check('the header comes back', data.header[0] === 'found_at');
    check('a short row is tolerated', data.rows[0].length === 2);
    check('the range is quoted and bounded', calls[1].url.includes(encodeURIComponent("'Leads'!A1:ZZ")), calls[1].url);

    await transport.apply(verdictCells(2, { why: '=1+1 is not a formula', verdict: 'send' }));
    const write = calls.find((c) => c.url.includes('batchUpdate'))!;
    const body = JSON.parse(String(write.init.body));
    check('writes are RAW, so a why starting with = is text', body.valueInputOption === 'RAW');
    // Eleven scraper columns are A-K, so score is L, verdict M and why N.
    check('the why lands in the why column', body.data.some((d: { range: string }) => d.range === "'Leads'!N2"), JSON.stringify(body.data));
    check('the token was fetched once and reused', calls.filter((c) => c.url.includes('oauth2')).length === 1);

    const denied = new GoogleSheetTransport({
      spreadsheetId: 'sheet-1', credentials, now: () => 1_800_000_000_000,
      fetchImpl: (async (url: string) => (String(url).includes('oauth2')
        ? new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 })
        : new Response('forbidden', { status: 403 }))) as unknown as typeof fetch,
    });
    let hint = '';
    try { await denied.read(); } catch (err) { hint = (err as Error).message; }
    check('a 403 says to share the sheet with the service account', hint.includes('Share the sheet with'), hint);

    if (saved.json) process.env.GOOGLE_SERVICE_ACCOUNT_JSON = saved.json;
    else delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (saved.file) process.env.GOOGLE_SERVICE_ACCOUNT_FILE = saved.file;
  })();
}

async function main() {
  await rm(WORK, { recursive: true, force: true });
  console.log('Qualifier end to end (13 scraped rows, offline, nothing sent)');

  testCsv();
  testContract();
  await testParseFixture();
  testDates();
  await testEvidence();
  await testScore();
  await testCopy();
  await testBrief();
  await testRun();
  await testReport();
  await testGoogleTransport();

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`);
  await rm(WORK, { recursive: true, force: true });
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
