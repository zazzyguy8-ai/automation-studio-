/**
 * Spec -> MP4. The same slides, moving.
 *
 * The deck is already a web page, so the motion is CSS and the renderer's job
 * is only to sample it. Every animation is declared `paused` and seeked with
 * the Web Animations API before each frame is captured, so the result is
 * deterministic: frame 37 is the same picture on a loaded machine as on an
 * idle one. Recording the page in real time would have been fewer lines and
 * would drop frames under load, which is exactly the kind of defect that only
 * shows up in the published post.
 *
 * Frames go to ffmpeg as a PNG sequence. The silent audio track is not an
 * oversight: Instagram rejects some video without one, and a carousel that
 * fails at the last step has already cost the whole render.
 */

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { CANVAS, type CarouselSpec, type Slide } from './types';
import { FIT, fontCss, pageHtml, resolveMedia } from './render';

export const MOTION = {
  fps: 30,
  /** Instagram's floor for a carousel video is 3s; this leaves room to breathe. */
  seconds: 4.5,
};

/** One ease for the whole system: quick off the mark, long settle, no bounce. */
const EASE = 'cubic-bezier(.22,.72,.18,1)';

/**
 * The timeline, in seconds. Written out rather than scattered through the
 * stylesheet so the choreography can be read in one place and retimed without
 * hunting for the number.
 */
const T = {
  chrome: { at: 0.0, dur: 0.5 },
  number: { at: 0.06, dur: 0.6 },
  headline: { at: 0.14, dur: 0.8 },
  sub: { at: 0.46, dur: 0.6 },
  bullet: { at: 0.44, step: 0.075, dur: 0.55 },
  frame: { at: 0.52, step: 0.1, dur: 0.75 },
  tile: { at: 0.46, step: 0.045, dur: 0.45 },
  pill: { at: 0.58, step: 0.06, dur: 0.5 },
  contact: { at: 0.95, dur: 0.6 },
  device: { at: 0.3, dur: 0.75 },
  sweep: { at: 0.6, dur: 0.75 },
  page: { at: 0.85, dur: 0.45 },
  scroll: { at: 1.5, dur: 2.8 },
};

/** `animation` shorthand with the play state baked in - every rule is paused. */
function anim(selector: string, body: string): string {
  return `${selector}{animation:${body};animation-fill-mode:both;animation-play-state:paused}`;
}

/** n rules of the same animation, each a step later. Staggers are not loops in CSS. */
function stagger(selector: string, name: string, t: { at: number; step: number; dur: number }, n: number): string {
  return Array.from(
    { length: n },
    (_, i) => anim(`${selector}:nth-child(${i + 1})`, `${name} ${t.dur}s ${EASE} ${(t.at + i * t.step).toFixed(3)}s`),
  ).join('\n');
}

export function motionCss(seconds = MOTION.seconds): string {
  return `
@keyframes rise{from{opacity:0;transform:translateY(42px)}to{opacity:1;transform:none}}
@keyframes riseSm{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
/* Masked from below: the headline arrives out of the slide rather than on top
   of it. The end inset is negative so the italic tail and descenders are not
   shaved off by the mask they came through. */
@keyframes reveal{
  from{opacity:0;transform:translateY(58px);clip-path:inset(100% 0 0 0)}
  to{opacity:1;transform:none;clip-path:inset(-30% -30% -30% -30%)}
}
@keyframes pop{from{opacity:0;transform:translateY(16px) scale(.94)}to{opacity:1;transform:none}}
@keyframes frameIn{from{opacity:0;transform:translateY(34px) scale(.96)}to{opacity:1;transform:none}}
/* A slow push on the stills, so a photograph is not a frozen rectangle in a
   moving slide. Linear, because an eased drift reads as a camera fault. */
@keyframes drift{from{transform:scale(1)}to{transform:scale(1.07)}}
@keyframes deviceIn{from{opacity:0;transform:translateY(64px)}to{opacity:1;transform:none}}
@keyframes sweep{0%{transform:scaleX(0);opacity:1}72%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
@keyframes pageIn{from{opacity:0;transform:translateY(0) scale(1.02)}to{opacity:1;transform:translateY(0) scale(1)}}
/* --scroll is measured in the page: the travel depends on how tall the site
   screenshot came out, which CSS cannot know. */
@keyframes scrollUp{from{transform:translateY(0)}to{transform:translateY(var(--scroll,0px))}}

${anim('.chrome', `fade ${T.chrome.dur}s ${EASE} ${T.chrome.at}s`)}
${anim('.wm', `fade ${T.chrome.dur}s ${EASE} ${T.chrome.at}s`)}
${anim('.numrow', `riseSm ${T.number.dur}s ${EASE} ${T.number.at}s`)}
${anim('.eyebrow', `rise ${T.number.dur}s ${EASE} ${T.number.at}s`)}
${anim('.slab', `reveal ${T.headline.dur}s ${EASE} ${T.headline.at}s`)}
${anim('.quote', `reveal ${T.headline.dur}s ${EASE} ${T.headline.at}s`)}
${anim('.sub', `riseSm ${T.sub.dur}s ${EASE} ${T.sub.at}s`)}
${anim('.attr', `fade ${T.sub.dur}s ${EASE} ${T.sub.at + 0.25}s`)}
${anim('.contact', `riseSm ${T.contact.dur}s ${EASE} ${T.contact.at}s`)}

${stagger('.bullets li', 'riseSm', T.bullet, 6)}
${stagger('.mosaic .frame', 'frameIn', T.frame, 6)}
${stagger('.tiles span', 'pop', T.tile, 12)}
${stagger('.tags .pill', 'pop', T.pill, 6)}

${anim('.frame img', `drift ${seconds}s linear 0s`)}
${anim('.laptop', `deviceIn ${T.device.dur}s ${EASE} ${T.device.at}s`)}
${anim('.phone', `deviceIn ${T.device.dur}s ${EASE} ${T.device.at + 0.12}s`)}
${anim('.laptop .sweep', `sweep ${T.sweep.dur}s linear ${T.sweep.at}s`)}
${anim('.phone .sweep', `sweep ${T.sweep.dur}s linear ${T.sweep.at + 0.18}s`)}
${anim('.viewport img', `pageIn ${T.page.dur}s ${EASE} ${T.page.at}s`)}
/* The scroll replaces pageIn's transform on the same element, so it is a
   second animation on a later delay rather than a longer first one. */
${anim('.laptop .viewport img', `scrollUp ${T.scroll.dur}s ${EASE} ${T.scroll.at}s`)}
${anim('.phone .viewport img', `scrollUp ${T.scroll.dur}s ${EASE} ${T.scroll.at + 0.15}s`)}
`;
}

/**
 * Measure each device screen and decide how far it scrolls.
 *
 * Capped rather than scrolled to the end: the site screenshot is 6500px tall
 * and the laptop screen is 360, so a full scroll inside 2.8 seconds is a grey
 * blur. Just under two screens reads as somebody looking at the page.
 */
const PREPARE = `() => {
  for (const vp of document.querySelectorAll('.viewport')) {
    const img = vp.querySelector('img');
    if (!img) continue;
    const travel = img.offsetHeight - vp.clientHeight;
    const cap = vp.clientHeight * (vp.closest('.phone') ? 1.35 : 1.8);
    vp.style.setProperty('--scroll', '-' + Math.max(0, Math.min(travel, cap)).toFixed(1) + 'px');
  }
}`;

const SEEK = `(ms) => {
  for (const a of document.getAnimations()) a.currentTime = ms;
}`;

export type MotionResult = { files: string[]; outDir: string; frames: number };

export async function renderMotion(
  spec: CarouselSpec,
  opts: {
    specDir: string;
    outDir: string;
    /** Slides to render as video, 1-based. Omitted: every slide but the first. */
    only?: number[];
    fps?: number;
    seconds?: number;
    /** libx264 quality. Lower is better and larger; 21 is a good post. */
    crf?: number;
    onFrame?: (done: number, total: number) => void;
  },
): Promise<MotionResult> {
  const fps = opts.fps ?? MOTION.fps;
  const seconds = opts.seconds ?? MOTION.seconds;
  const frames = Math.round(fps * seconds);

  const slides = await resolveMedia(spec.slides, opts.specDir);
  // The cover is left out by default because a carousel's first frame is its
  // thumbnail everywhere it is not playing, and frame zero of an entrance is
  // an empty slide.
  const wanted = new Set(opts.only ?? slides.map((_, i) => i + 1).slice(1));

  const html = pageHtml(spec, slides, await fontCss(), motionCss(seconds));
  await fs.mkdir(opts.outDir, { recursive: true });
  const htmlPath = path.join(opts.outDir, '_motion.html');
  await fs.writeFile(htmlPath, html, 'utf8');

  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'carousel-frames-'));
  const files: string[] = [];

  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        // Video is published at exactly 1080x1350; a larger capture is thrown
        // away by Instagram's encoder and triples the render.
        viewport: { width: CANVAS.width, height: CANVAS.height },
        deviceScaleFactor: 1,
      });
      await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
      await page.evaluate('document.fonts.ready');
      await page.evaluate(`(${FIT})()`);
      await page.evaluate(`(${PREPARE})()`);

      const nodes = await page.locator('.slide').all();
      const shot = nodes
        .map((node, i) => ({ node, n: i + 1 }))
        .filter(({ n }) => wanted.has(n));
      for (const { n } of shot) await fs.mkdir(path.join(work, String(n)), { recursive: true });

      for (let f = 0; f < frames; f++) {
        await page.evaluate(`(${SEEK})(${((f / fps) * 1000).toFixed(3)})`);
        for (const { node, n } of shot) {
          await node.screenshot({ path: path.join(work, String(n), `${String(f).padStart(4, '0')}.png`) });
        }
        opts.onFrame?.(f + 1, frames);
      }
    } finally {
      await browser.close();
    }

    for (const n of [...wanted].sort((a, b) => a - b)) {
      const file = path.join(opts.outDir, `${String(n).padStart(2, '0')}.mp4`);
      await encode(path.join(work, String(n)), file, fps, opts.crf ?? 21);
      files.push(file);
    }
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }

  return { files, outDir: opts.outDir, frames };
}

function encode(frameDir: string, out: string, fps: number, crf: number): Promise<void> {
  const args = [
    '-y', '-loglevel', 'error',
    '-framerate', String(fps),
    '-i', path.join(frameDir, '%04d.png'),
    // Silent stereo track. Instagram accepts video without audio
    // inconsistently; a 4 KB null track costs nothing and removes the doubt.
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf),
    '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '96k', '-shortest',
    '-movflags', '+faststart',
    out,
  ];
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (c) => { err += c.toString(); });
    p.on('error', (e) =>
      reject(new Error(`ffmpeg could not be started (${e.message}). Install ffmpeg to render motion.`)),
    );
    p.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg failed on ${path.basename(out)}:\n${err.trim()}`)),
    );
  });
}

/** Slides that carry a device mockup, 1-based - the ones motion is really for. */
export function deviceSlides(slides: Slide[]): number[] {
  return slides
    .map((s, i) => (s.kind === 'numbered' && s.devices ? i + 1 : 0))
    .filter(Boolean);
}
