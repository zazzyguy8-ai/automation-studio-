/**
 * Pull reach and engagement for everything the ledger says we posted, and
 * write the numbers back into it.
 *
 *   npm run insights
 *
 * Instagram's metric names move. `impressions` was retired for media created
 * after July 2024 and `plays` became `views`, so the client asks for each
 * metric separately and keeps whatever the account can actually serve. A post
 * that returns three metrics instead of six is reported as such rather than
 * failing the run.
 */

import { configFromEnv, mediaInsights } from '../src/lib/social/instagram';
import { readLedger, record } from '../src/lib/social/ledger';

async function main() {
  const cfg = configFromEnv();
  if (!('config' in cfg)) {
    console.error(`\n  Cannot read insights: ${cfg.missing.join(' and ')} not set.\n`);
    process.exit(1);
  }

  const { entries } = await readLedger();
  const posted = entries.filter((e) => e.published?.mediaId);
  if (posted.length === 0) {
    console.log('\n  Nothing in the ledger has been published yet.\n');
    return;
  }

  console.log(`\n  ${posted.length} published post${posted.length === 1 ? '' : 's'}\n`);
  const rows: Array<{ slug: string; reach: number; interactions: number }> = [];

  for (const entry of posted) {
    try {
      const got = await mediaInsights(cfg.config, entry.published!.mediaId);
      await record({ ...entry, insights: { at: new Date().toISOString(), metrics: got.metrics } });
      const m = got.metrics;
      const summary = Object.entries(m).map(([k, v]) => `${k} ${v}`).join('  ');
      console.log(`  ${entry.slug.padEnd(28)} ${summary || '(no metrics available)'}`);
      rows.push({
        slug: entry.slug,
        reach: m.reach ?? 0,
        interactions: m.total_interactions ?? (m.likes ?? 0) + (m.comments ?? 0) + (m.saved ?? 0),
      });
    } catch (err) {
      // One unreadable post must not cost the rest of the report.
      console.log(`  ${entry.slug.padEnd(28)} could not be read: ${(err as Error).message}`);
    }
  }

  const ranked = rows.filter((r) => r.reach > 0).sort((a, b) => b.interactions / b.reach - a.interactions / a.reach);
  if (ranked.length > 1) {
    console.log('\n  By engagement rate:');
    for (const r of ranked.slice(0, 5)) {
      console.log(`    ${((r.interactions / r.reach) * 100).toFixed(1)}%  ${r.slug}`);
    }
  }
  console.log();
}

main().catch((err) => {
  console.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
  process.exit(1);
});
