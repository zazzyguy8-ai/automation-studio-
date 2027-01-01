/**
 * Burned-in captions for vertical social video.
 *
 * The reference teardown (see lib/styles/story-noir.mjs) showed a caption on
 * essentially every frame, two to four words at a time, changing on roughly
 * every speech beat. An SRT cue per sentence is far too slow for that, so
 * sentences get cut into chunks here.
 *
 * ON ACCURACY, because it matters and it is easy to overclaim: every SENTENCE
 * boundary is measured - narrate() synthesises one wav per sentence and reads
 * its real duration. The chunk boundaries INSIDE a sentence are not measured;
 * they are apportioned by character count, because Piper's alignment API
 * returns an empty list for this voice, so real word timings are not
 * available. Character count is a decent proxy for speech duration at this
 * granularity (a chunk is under a second), and drift cannot accumulate past
 * the end of its sentence, which is pinned to measured audio. It is still an
 * approximation, and that is why the SRT written for the platform keeps the
 * measured sentence cues rather than these.
 */

/** Words that should not be left stranded at the start of a chunk. */
const GLUE = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'is', 'it', 'and', 'or', 'your', 'you']);

/**
 * Cut one sentence into caption-sized chunks.
 * Greedy by character budget, with a hard word ceiling, then a tidy-up pass
 * that pulls a trailing glue word forward rather than stranding it.
 */
export function chunkWords(text, { maxWords = 4, maxChars = 22 } = {}) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];

  const chunks = [];
  let cur = [];
  let len = 0;
  for (const w of words) {
    const extra = cur.length ? w.length + 1 : w.length;
    if (cur.length && (cur.length >= maxWords || len + extra > maxChars)) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += cur.length === 1 ? w.length : w.length + 1;
    // A clause boundary is a better place to cut than a character budget.
    // Without this, "...this morning, your bank balance changed" breaks as
    // "THIS" / "MORNING, YOUR BANK", which reads as a stumble.
    if (/[,;:\u2014]$/.test(w)) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
  }
  if (cur.length) chunks.push(cur);

  // A chunk that begins with a glue word reads as a stumble; move it back.
  for (let i = 1; i < chunks.length; i++) {
    const first = chunks[i][0].replace(/[^\p{L}']/gu, '').toLowerCase();
    if (chunks[i].length > 1 && GLUE.has(first) && chunks[i - 1].length < maxWords) {
      chunks[i - 1].push(chunks[i].shift());
    }
  }
  return chunks.filter((c) => c.length);
}

/**
 * Expand measured sentence cues into chunk cues.
 *
 * `captions` is what narrate() returns: one entry per sentence, with start and
 * end measured from that sentence's own audio. Each sentence's span is divided
 * between its chunks in proportion to their character length.
 *
 * `emphasis` is the set of words to paint in the accent colour. It is passed
 * separately rather than marked up inside the narration, because the narration
 * string goes to the TTS verbatim and any markup would be read aloud.
 */
export function buildCaptionCues(captions, { emphasis = [], maxWords = 4, maxChars = 22 } = {}) {
  const hot = new Set(emphasis.map((w) => normalise(w)));
  const cues = [];

  for (const cue of captions) {
    const chunks = chunkWords(cue.text, { maxWords, maxChars });
    if (!chunks.length) continue;

    const weights = chunks.map((c) => c.join(' ').length);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    const span = cue.end - cue.start;

    let acc = 0;
    chunks.forEach((words, i) => {
      const share = (weights[i] / totalWeight) * span;
      const start = cue.start + acc;
      acc += share;
      cues.push({
        start,
        // The last chunk is pinned to the sentence's measured end, so rounding
        // inside a sentence can never push a cue past its own audio.
        end: i === chunks.length - 1 ? cue.end : cue.start + acc,
        scene: cue.scene,
        words: words.map((w) => ({ text: w, hot: hot.has(normalise(w)) })),
      });
    });
  }
  return cues;
}

/** Compare words ignoring case and surrounding punctuation. */
function normalise(w) {
  return String(w).toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
}
