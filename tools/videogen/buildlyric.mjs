#!/usr/bin/env node
/**
 * buildlyric - render a lyric video from a JSON shot list.
 *
 *   node buildlyric.mjs scripts/<name>.json
 *
 * Separate from build.mjs on purpose. build.mjs is voice-first: it synthesises
 * narration and measures every scene from its own audio. A song has no
 * narration to measure - the timings come from the track, so the script
 * carries them and the renderer obeys. Mixing the two would mean one pipeline
 * with a mode flag and two sets of assumptions about where time comes from.
 *
 * Audio: a lyric video should carry the real song, and the real song should be
 * added in the TikTok or Reels editor. That is not a workaround - using the
 * platform's own licensed audio is both the legal route and the one that gets
 * a trending sound's distribution. The optional bed here is scratch, so the
 * export is not silent while someone judges the motion.
 */

import { readFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join, resolve, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { createRequire } from 'module';

const { chromium } = createRequire(import.meta.url)('playwright');
import { buildLyricFilm } from './lib/lyricfilm.mjs';

const root = dirname(fileURLToPath(import.meta.url));

function run(cmd, args) {
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (c) => (c === 0 ? ok() : no(new Error(`${cmd} exited ${c}\n${err.slice(-2000)}`))));
  });
}

const specPath = resolve(process.argv[2] ?? '');
if (!existsSync(specPath)) {
  console.error('usage: node buildlyric.mjs scripts/<name>.json');
  process.exit(1);
}
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const slug = basename(specPath).replace(/\.json$/, '');
const fps = spec.fps ?? 30;
const [W, H] = spec.resolution ?? [1080, 1920];

// Length is whatever the last shot and the last lyric agree on.
const lastShot = spec.shots.at(-1);
const total = spec.duration
  ?? Math.max(lastShot.end ?? 0, ...(spec.lyrics ?? []).map((l) => l.end ?? 0));
if (!total) throw new Error('cannot tell how long the film is: give duration, or an end on the last shot');

const work = join('/tmp', `videogen-${slug}`);
const frameDir = join(work, 'frames');
rmSync(work, { recursive: true, force: true });
mkdirSync(frameDir, { recursive: true });
const outDir = join(root, 'out');
mkdirSync(outDir, { recursive: true });

console.log(`${spec.title ?? slug}: ${total.toFixed(2)}s, ${W}x${H}, ${fps}fps, ${spec.shots.length} shots`);

// ---- 1. Paint every frame.
const html = buildLyricFilm(spec);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });

const frames = Math.round(total * fps);
const t0 = Date.now();
for (let i = 0; i < frames; i++) {
  const t = i / fps;
  await page.evaluate((tt) => window.renderFrame(tt), t);
  await page.screenshot({
    path: join(frameDir, `f${String(i + 1).padStart(6, '0')}.jpg`),
    type: 'jpeg',
    quality: 94,
  });
  if (i % 60 === 0) process.stdout.write(`\r  frame ${i + 1}/${frames}`);
}
console.log(`\r  ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s      `);
await browser.close();

// ---- 2. Audio.
//
// spec.audio points at a real track and is for CHECKING SYNC ONLY - the file
// it produces is a preview, not an upload. The upload gets its sound added in
// the TikTok or Reels editor, which is both the licensed route and the one
// that picks up a trending sound's distribution. No track is committed here.
let bed = null;
if (spec.audio) {
  bed = resolve(dirname(specPath), spec.audio);
  if (!existsSync(bed)) throw new Error(`audio not found: ${bed}`);
  console.log(`  audio: ${basename(bed)} (preview only - add the sound in-app for the real post)`);
} else if (spec.music) {
  bed = join(work, 'bed.wav');
  await run('python3', ['-I', join(root, 'lib', 'music.py'),
    bed, total.toFixed(3), String(spec.music.seed ?? 7)]);
  console.log(`  scratch bed: ${total.toFixed(1)}s (replace with the real song in-app)`);
}

// ---- 3. Assemble.
const mp4 = join(outDir, `${slug}.mp4`);
await run('ffmpeg', ['-y', '-v', 'error',
  '-framerate', String(fps), '-i', join(frameDir, 'f%06d.jpg'),
  ...(bed ? ['-i', bed, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k']
          : ['-map', '0:v', '-an']),
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
  '-shortest', '-movflags', '+faststart', mp4]);

// ---- 4. A contact sheet, so the shot list can be checked at a glance.
await run('ffmpeg', ['-y', '-v', 'error', '-i', mp4,
  '-vf', `fps=2,scale=216:384,tile=6x4`, '-frames:v', '1',
  join(outDir, `${slug}-contact.jpg`)]);

console.log(`\n${mp4}`);
await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size',
  '-show_entries', 'stream=width,height', '-of', 'default=nw=1', mp4]);
console.log(`  contact sheet: ${join(outDir, `${slug}-contact.jpg`)}`);
