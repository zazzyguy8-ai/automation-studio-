/**
 * The three fixture promoters, served over the same interface as the network.
 *
 * `npm run qualify -- run --sheet fixtures/sheets/events-week-1.csv --offline`
 * has to produce real verdicts and real briefs on a machine with no network
 * and no keys, or the first thing anyone sees is thirteen rows of "site could
 * not be read". Every hostname in the fixture sheet ends in .test, which
 * cannot resolve, so a mistake here fails loudly instead of quietly fetching a
 * real company's website.
 */
import { fixtureFetcher } from '@/lib/scrape/fixture-fetcher';
import type { Fetcher } from '@/lib/scrape/crawl';

export const FIXTURE_SITES: Record<string, string> = {
  'kabinet-klub.test': 'kabinet-klub',
  'nocny-vlak.test': 'nocny-vlak',
  'letne-pole.test': 'letne-pole',
};

export function fixtureSiteFetcher(sites: Record<string, string> = FIXTURE_SITES): Fetcher {
  return async (url) => {
    const host = new URL(url).hostname;
    const dir = sites[host.replace(/^www\./, '')];
    // Not a 0: the sheet deliberately contains domains with no fixture, and
    // "their host said no" is what the qualifier has to cope with.
    if (!dir) return { status: 404, html: '' };
    return fixtureFetcher(dir, `https://${host}`)(url);
  };
}
