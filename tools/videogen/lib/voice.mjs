/**
 * Narration with a local neural voice (Piper). No API, no credits, no network
 * at render time once the model is cached.
 *
 * The important part is not that it speaks - it is that it REPORTS how long it
 * spoke for. Every scene's duration is measured from its own audio, so the
 * visuals are cut to the voice instead of the voice being squeezed into
 * guessed timings. That is what makes a script a film without anyone timing it
 * by hand.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

const run = promisify(execFile);

/** Where the ~116 MB voice model lives. Never committed; fetched on first use. */
export const VOICE_DIR =
  process.env.VIDEOGEN_VOICE_DIR ??
  join(process.env.HOME ?? '/tmp', '.cache', 'videogen-voices');

const VOICES = {
  // Official GitHub release assets. huggingface.co serves these too, but its
  // large-file CDN is not reachable from every sandbox, and GitHub is.
  'ryan-high': {
    url: 'https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-us-ryan-high.tar.gz',
    model: 'en-us-ryan-high.onnx',
    config: 'en-us-ryan-high.onnx.json',
  },
};

export async function ensureVoice(name = 'ryan-high') {
  const v = VOICES[name];
  if (!v) throw new Error(`Unknown voice "${name}". Known: ${Object.keys(VOICES).join(', ')}`);
  const model = join(VOICE_DIR, v.model);
  const config = join(VOICE_DIR, v.config);
  try {
    await access(model);
    await access(config);
    return { model, config };
  } catch {
    /* not cached yet */
  }
  await mkdir(VOICE_DIR, { recursive: true });
  const tgz = join(VOICE_DIR, 'voice.tar.gz');
  await run('curl', ['-sL', '--max-time', '300', '-o', tgz, v.url]);
  await run('tar', ['-xzf', tgz, '-C', VOICE_DIR]);
  return { model, config };
}

/** Seconds of audio in a file, straight from the container. */
export async function durationOf(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1',
    file,
  ]);
  const d = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(d)) throw new Error(`Could not read a duration from ${file}`);
  return d;
}

/**
 * Split a line into sentences. Captions are cut here, so this is also what
 * decides where a subtitle breaks.
 */
export function sentences(text) {
  return String(text)
    .split(/(?<=[.?!])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Build the whole narration track.
 *
 * All lines are spoken by one Python process that loads the voice once. Doing
 * it per line reloads the 116 MB model each time - measured at about 2.5
 * minutes a line against 19 seconds for nine lines batched, a ~70x difference.
 *
 * Each scene gets its line, then `pad` seconds of silence so the cut does not
 * land on the final consonant. Returns the master wav plus the exact start and
 * end of every scene, in seconds.
 */
export async function narrate(scenes, workDir, opts = {}) {
  const { pad = 0.45, lengthScale = 1.05, voice = 'ryan-high', sentenceGap = 0.22 } = opts;
  const gapJobs = [];
  const { model, config } = await ensureVoice(voice);
  await mkdir(workDir, { recursive: true });

  // One synthesis per SENTENCE, not per scene. Two reasons: every caption
  // then has a measured start and end rather than a guess interpolated across
  // a scene, and the small gap between sentences reads as natural phrasing.
  const lines = [];
  scenes.forEach((sc, i) => {
    sentences(sc.narration ?? '').forEach((text, j) => {
      lines.push({ id: `line-${String(i).padStart(3, '0')}-${String(j).padStart(2, '0')}`, text, i, j });
    });
  });

  const spoken = new Map();
  if (lines.length) {
    const jobFile = join(workDir, 'synth-job.json');
    await writeFile(jobFile, JSON.stringify({
      model, config, length_scale: lengthScale, out_dir: workDir,
      lines: lines.map(({ id, text }) => ({ id, text })),
    }), 'utf8');
    // -I keeps the interpreter from importing anything out of the working
    // directory, which may hold downloaded material.
    const { stdout } = await run(
      'python3',
      ['-I', join(import.meta.dirname, 'synth.py'), jobFile],
      { maxBuffer: 16 * 1024 * 1024 },
    );
    const manifest = JSON.parse(stdout);
    for (const [n, entry] of manifest.lines.entries()) {
      const { i, text } = lines[n];
      if (!spoken.has(i)) spoken.set(i, []);
      spoken.get(i).push({ ...entry, text });
    }
  }

  const timeline = [];
  const captions = [];
  const parts = [];
  let t = 0;

  for (const [i, scene] of scenes.entries()) {
    const pieces = spoken.get(i) ?? [];
    let said = 0;

    pieces.forEach((piece, j) => {
      captions.push({
        scene: i,
        start: t + said,
        end: t + said + piece.duration,
        text: piece.text,
      });
      parts.push(piece.path);
      said += piece.duration;

      // A breath between sentences, inside the scene.
      if (j < pieces.length - 1 && sentenceGap > 0.001) {
        const gap = join(workDir, `gap-${String(i).padStart(3, '0')}-${j}.wav`);
        gapJobs.push({ path: gap, seconds: sentenceGap });
        parts.push(gap);
        said += sentenceGap;
      }
    });

    // A scene may insist on being longer than its line (a slow reveal, a
    // lingering end card), but never shorter than it.
    const hold = Math.max(scene.minDuration ?? 0, said + pad);
    const silence = hold - said;
    if (silence > 0.001) {
      const sil = join(workDir, `sil-${String(i).padStart(3, '0')}.wav`);
      await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
        '-i', `anullsrc=r=22050:cl=mono:d=${silence.toFixed(3)}`, sil]);
      parts.push(sil);
    }

    timeline.push({ index: i, start: t, end: t + hold, spoken: said, hold });
    t += hold;
  }

  // The inter-sentence gaps, made once each. Their durations are already
  // accounted for in the caption times above.
  for (const g of gapJobs) {
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
      '-i', `anullsrc=r=22050:cl=mono:d=${g.seconds.toFixed(3)}`, g.path]);
  }

  const listFile = join(workDir, 'concat.txt');
  await writeFile(listFile, parts.map((p) => `file '${p}'`).join('\n'), 'utf8');
  const master = join(workDir, 'narration.wav');
  await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0',
    '-i', listFile, '-c', 'copy', master]);

  return { master, timeline, captions, total: t };
}
