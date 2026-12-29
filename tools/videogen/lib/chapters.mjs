/**
 * Chapter rules.
 *
 * YouTube does not merely ignore a chapter that breaks its rules - it turns
 * chapters off for the whole video. So the list has to satisfy all of them or
 * it is worse than sending none: at least three chapters, the first at 0:00,
 * and no two closer than ten seconds.
 *
 * Scenes are cut to narration, and a short line makes a short scene, so a
 * one-chapter-per-scene list routinely breaks the ten second rule. Where it
 * does, the later chapter is dropped and the earlier one simply covers both.
 * Keeping the earlier label is deliberate: its timestamp is the one a viewer
 * would click to reach that passage.
 */

export const MIN_GAP_SECONDS = 10;
export const MIN_CHAPTERS = 3;

export function mmss(totalSeconds) {
  const t = Math.floor(totalSeconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function parseMmss(stamp) {
  const [m, s] = stamp.split(':');
  return Number(m) * 60 + Number(s);
}

/**
 * @param {{seconds:number,label:string}[]} chapters in ascending time order
 * @returns {{seconds:number,label:string}[]} a list that satisfies the rules,
 *   or an empty list when too few survive to be worth sending at all.
 */
export function enforceChapterRules(chapters, minGap = MIN_GAP_SECONDS) {
  const kept = [];
  for (const c of chapters) {
    if (!kept.length) {
      // The first must sit at zero whatever its scene's start time.
      kept.push({ seconds: 0, label: c.label });
      continue;
    }
    if (c.seconds - kept[kept.length - 1].seconds >= minGap) kept.push(c);
  }
  return kept.length >= MIN_CHAPTERS ? kept : [];
}

/** Render to the form YouTube reads out of a description. */
export function formatChapters(chapters) {
  return chapters.map((c) => `${mmss(c.seconds)} ${c.label}`).join('\n');
}
