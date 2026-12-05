/**
 * Slide markup. One function per slide kind, plus the page chrome they share.
 *
 * Everything is plain HTML and CSS rendered by headless Chromium. No canvas
 * drawing, no image library doing typography badly: the layout engine that
 * already knows how to set type is the one setting the type.
 */

import { CANVAS, type Media, type Slide } from './types';
import { BRAND, surfaceFor, voltageSurface, type Surface, type SurfaceRole, type Theme } from '../brand/tokens';
import { markSvg } from '../brand/logo';

/** HTML-escape. Copy is user data and may contain & or <. */
function esc(s: string): string {
  return s
    .replace(/(\w)'(\w)/g, '$1\u2019$2')
    .replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
    );
}

/** Author newlines are the only line breaks we honour; the rest is the engine's. */
function lines(s: string): string {
  return esc(s).split('\n').join('<br>');
}

function mediaFrame(m: Media, extraClass = ''): string {
  const fit = m.fit ?? 'cover';
  const pos = m.position ?? '50% 50%';
  const cap = m.caption ? `<span class="mcap">${esc(m.caption)}</span>` : '';
  return `<figure class="frame ${extraClass}">
    <img src="${esc(m.src)}" style="object-fit:${fit};object-position:${pos}">
    ${cap}
  </figure>`;
}

/**
 * A mosaic that stays balanced at any count rather than leaving a hole.
 * One image bleeds full width; the rest tile on a 6-column grid.
 */
function mosaic(media: Media[]): string {
  if (media.length === 0) return '';
  if (media.length === 1) return `<div class="mosaic one">${mediaFrame(media[0])}</div>`;
  const spans: Record<number, string[]> = {
    2: ['c3 r2', 'c3 r2'],
    3: ['c3 r2', 'c3 r1', 'c3 r1'],
    4: ['c3 r1', 'c3 r1', 'c3 r1', 'c3 r1'],
    5: ['c2 r2', 'c2 r1', 'c2 r1', 'c2 r1', 'c2 r1'],
    6: ['c2 r1', 'c2 r1', 'c2 r1', 'c2 r1', 'c2 r1', 'c2 r1'],
  };
  const take = media.slice(0, 6);
  const plan = spans[take.length] ?? spans[6];
  return `<div class="mosaic grid n${take.length}">
    ${take.map((m, i) => mediaFrame(m, plan[i])).join('')}
  </div>`;
}

/**
 * Laptop and phone, cropped by the slide edge. The frames are drawn in CSS
 * rather than composited from a mockup PNG, so they take the theme's colours
 * and never arrive at the wrong resolution.
 */
function devices(d: { desktop?: Media; mobile?: Media }): string {
  if (!d.desktop && !d.mobile) return '';
  // The viewport clips; the image inside it is full-page and taller than the
  // frame, which is what lets the motion renderer scroll it.
  const view = (m: Media) =>
    `<div class="viewport"><img src="${esc(m.src)}"><span class="sweep"></span></div>`;
  const laptop = d.desktop
    ? `<div class="laptop">
        <div class="shell">
          <div class="browser"><i></i><i></i><i></i><span class="url">${esc(BRAND.domain)}</span></div>
          ${view(d.desktop)}
        </div>
        <div class="base"></div>
      </div>`
    : '';
  const phone = d.mobile ? `<div class="phone"><div class="shell">${view(d.mobile)}</div></div>` : '';
  return `<div class="devices">${laptop}${phone}</div>`;
}

/**
 * A row of labels along the bottom edge - the steps of a process, not a list
 * to read. Kept as chips rather than a filled grid: ten words stretched over
 * the lower half of a 1350px slide gives each one a box it cannot fill.
 */
function tileWall(tiles: string[]): string {
  if (tiles.length === 0) return '';
  return `<div class="tiles">${tiles.slice(0, 12).map((x) => `<span>${esc(x)}</span>`).join('')}</div>`;
}

function bulletList(bullets: string[]): string {
  if (bullets.length === 0) return '';
  return `<ul class="bullets">${bullets
    .slice(0, 6)
    .map((b) => `<li><span class="arrow">&#8594;</span><span>${esc(b)}</span></li>`)
    .join('')}</ul>`;
}

function slideBody(slide: Slide, autoNumber: number): string {
  switch (slide.kind) {
    case 'cover':
      return `<div class="body cover">
        ${slide.eyebrow ? `<p class="eyebrow">${lines(slide.eyebrow)}</p>` : ''}
        <h1 class="slab fit">${lines(slide.headline)}</h1>
        ${slide.sub ? `<p class="sub">${lines(slide.sub)}</p>` : ''}
      </div>`;

    case 'numbered': {
      const n = String(slide.number ?? autoNumber).padStart(2, '0');
      const hasMedia =
        (slide.media?.length ?? 0) > 0 ||
        (slide.tiles?.length ?? 0) > 0 ||
        Boolean(slide.devices?.desktop || slide.devices?.mobile);
      const onlyTiles = (slide.tiles?.length ?? 0) > 0 && !slide.devices && !slide.media?.length;
      return `<div class="body numbered${hasMedia ? ' with-media' : ''}${onlyTiles ? ' with-tiles' : ''}">
        <div class="numrow">
          <span class="num ghost">${n[0]}</span><span class="num solid">${n.slice(1)}</span>
        </div>
        <h1 class="slab fit">${lines(slide.title)}${
          slide.titleTail ? `<span class="tail">${esc(slide.titleTail)}</span>` : ''
        }</h1>
        ${bulletList(slide.bullets ?? [])}
        ${tileWall(slide.tiles ?? [])}
        ${slide.devices ? devices(slide.devices) : mosaic(slide.media ?? [])}
      </div>`;
    }

    case 'statement':
      return `<div class="body statement">
        <blockquote class="quote fit-quote">${lines(slide.quote)}</blockquote>
        ${slide.attribution ? `<p class="attr">${esc(slide.attribution)}</p>` : ''}
      </div>`;

    case 'cta':
      return `<div class="body cta">
        ${slide.eyebrow ? `<p class="eyebrow">${lines(slide.eyebrow)}</p>` : ''}
        <h1 class="slab fit">${lines(slide.headline)}</h1>
        ${
          slide.tags?.length
            ? `<div class="tags">${slide.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>`
            : ''
        }
        ${
          slide.contact
            ? `<div class="contact">
                ${slide.contactNote ? `<p class="cnote">${esc(slide.contactNote)}</p>` : ''}
                <p class="caddr">${esc(slide.contact)}</p>
              </div>`
            : ''
        }
      </div>`;
  }
}

/** Working slides sign at the top; the cover and the sign-off sign at the foot. */
function showMarkTop(slide: Slide): boolean {
  return slide.kind === 'numbered';
}

/**
 * The colour a slide takes, from what it is rather than where it sits.
 *
 * Cover and call to action are the brand colour, so the deck opens and closes
 * on it. The statement is the one break. Everything else shares a surface:
 * the photographs supply the variety, and four slides that agree on a
 * background are what makes them read as one post.
 */
function roleOf(slide: Slide): SurfaceRole {
  if (slide.surface) return slide.surface;
  if (slide.kind === 'cover' || slide.kind === 'cta') return 'brand';
  if (slide.kind === 'statement') return 'break';
  return 'base';
}

export function slideHtml(
  slide: Slide,
  index: number,
  total: number,
  autoNumber: number,
  t: Theme,
  brand: string,
): string {
  const s: Surface = slide.voltage ? voltageSurface(t) : surfaceFor(t, roleOf(slide));
  const vars = `--bg:${s.bg};--fg:${s.fg};--dim:${s.dim};--line:${s.line};--accent:${s.accent}`;
  return `<section class="slide ${slide.kind}" style="${vars}">
    <div class="rules" aria-hidden="true"></div>
    <header class="chrome">
      ${
        showMarkTop(slide)
          ? `<span class="brandmark">${markSvg(s.fg)}<span class="bname">${esc(brand)}</span></span>`
          : '<span></span>'
      }
      <span class="counter">${index + 1}/${total}</span>
    </header>
    ${slideBody(slide, autoNumber)}
    ${
      showMarkTop(slide)
        ? ''
        : `<footer class="wm">${markSvg(s.fg)}<span class="bname">${esc(brand)}</span></footer>`
    }
  </section>`;
}

/**
 * The sizes below are in canvas pixels (1080x1350) and are the whole design.
 * `fit` headlines are shrunk to width by the script in render.ts, so the value
 * here is a ceiling, not a promise.
 */
export function css(t: Theme): string {
  return `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#111}
body{-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}

.slide{
  position:relative;width:${CANVAS.width}px;height:${CANVAS.height}px;
  background:var(--bg);color:var(--fg);overflow:hidden;
  font-family:${t.type.sans},system-ui,sans-serif;
  display:flex;flex-direction:column;
  padding:64px 72px 72px;
}

/* Faint construction grid, like a design file left visible on purpose. */
.rules{
  position:absolute;inset:0;pointer-events:none;opacity:.5;
  background-image:
    repeating-linear-gradient(to right,var(--line) 0 1px,transparent 1px 180px),
    repeating-linear-gradient(to bottom,var(--line) 0 1px,transparent 1px 180px);
  background-position:72px 64px;
  mask-image:linear-gradient(to bottom,transparent 0,#000 12%,#000 88%,transparent 100%);
}

.chrome{display:flex;align-items:center;justify-content:space-between;position:relative;z-index:2}
.brandmark,.wm{display:flex;align-items:center;gap:12px}
.brandmark{opacity:.55}
.brandmark svg,.wm svg{width:30px;height:30px;display:block}
.bname{font-size:26px;font-weight:600;letter-spacing:-.015em}
.counter{
  font-size:24px;font-weight:600;color:var(--fg);opacity:.7;
  border:1.5px solid currentColor;border-radius:999px;padding:6px 18px;
}

.body{flex:1;display:flex;flex-direction:column;position:relative;z-index:2;min-height:0}

/* ---- shared type ---- */
.eyebrow{
  font-family:${t.type.display},Georgia,serif;font-style:italic;font-weight:400;
  font-size:104px;line-height:1;color:var(--fg);opacity:.85;letter-spacing:-.02em;
}
.slab{
  font-weight:${t.type.headlineWeight};letter-spacing:${t.type.headlineTracking}em;
  line-height:.86;text-transform:uppercase;font-size:190px;
  white-space:nowrap;
}
.slab .tail{
  font-family:${t.type.display},Georgia,serif;font-style:italic;font-weight:400;
  text-transform:none;letter-spacing:-.01em;font-size:.52em;margin-left:.12em;
  vertical-align:.08em;color:var(--accent);
}
.sub{font-size:30px;color:var(--dim);margin-top:28px;max-width:72%;line-height:1.35}

/* ---- cover ---- */
.cover{justify-content:center;gap:4px}
.cover .eyebrow{margin-bottom:-6px}

/* ---- numbered ---- */
.numbered{gap:0}
.numrow{display:flex;justify-content:flex-end;align-items:baseline;margin-top:-8px}
.num{font-size:150px;font-weight:${t.type.headlineWeight};line-height:1;letter-spacing:-.04em}
.num.ghost{opacity:.22;margin-right:22px}
.num.solid{color:var(--accent)}
.numbered .slab{margin-top:28px}
/* With no mosaic to fill the lower half, centre the type block instead of
   leaving a third of the slide empty under it. */
.numbered:not(.with-media) .slab{margin-top:auto}
.numbered:not(.with-media) .bullets{margin-bottom:auto}
.numbered:not(.with-media) .slab{font-size:210px}
.numbered.with-media .slab{font-size:168px}
.bullets{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:18px 48px;margin-top:48px}
.bullets li{display:flex;gap:16px;align-items:flex-start;font-size:32px;line-height:1.25;color:var(--fg)}
.arrow{color:var(--accent);flex:none;font-weight:600}

/* ---- media ---- */
.mosaic{margin-top:auto;padding-top:48px}
.mosaic.one .frame{height:520px}
.mosaic.grid{display:grid;grid-template-columns:repeat(6,1fr);grid-auto-rows:248px;gap:14px}
.frame{
  position:relative;overflow:hidden;border-radius:20px;background:var(--line);
  box-shadow:0 24px 60px -24px rgba(0,0,0,.45);
}
.frame img{width:100%;height:100%;display:block}
.mcap{
  position:absolute;left:16px;bottom:14px;font-size:19px;font-weight:600;color:#fff;
  background:rgba(0,0,0,.45);padding:4px 12px;border-radius:999px;backdrop-filter:blur(6px);
}
.c2{grid-column:span 2}.c3{grid-column:span 3}
.r1{grid-row:span 1}.r2{grid-row:span 2}

/* ---- devices ---- */
/* The laptop sits on the baseline and the phone overlaps it, both cropped by
   the slide edge: a screen shown whole reads as a screenshot of a screenshot,
   a screen running off the frame reads as a thing on a desk. */
.devices{margin-top:auto;padding-top:48px;position:relative;height:470px}
.laptop{position:absolute;left:0;bottom:-78px;width:720px}
.laptop .shell{
  height:404px;display:flex;flex-direction:column;overflow:hidden;
  border-radius:16px 16px 0 0;background:var(--line);
  border:11px solid var(--fg);border-bottom:0;
  box-shadow:0 30px 70px -28px rgba(0,0,0,.5);
}
.laptop .base{height:18px;border-radius:0 0 7px 7px;background:var(--fg);opacity:.92}
/* Browser chrome in the device's own colours rather than a grey Mac bar: it
   reads as one object, and a borrowed OS chrome dates the slide. */
.browser{height:44px;flex:none;display:flex;align-items:center;gap:9px;padding:0 17px;background:var(--fg)}
.browser i{width:11px;height:11px;border-radius:50%;background:var(--bg);opacity:.3;flex:none}
.browser .url{
  margin-left:12px;padding:5px 20px;border-radius:999px;background:rgba(0,0,0,.07);
  font-size:17px;font-weight:500;color:var(--bg);opacity:.8;letter-spacing:.005em;
}
.phone{position:absolute;right:0;bottom:-104px;width:238px;z-index:3}
.phone .shell{
  height:470px;display:flex;flex-direction:column;overflow:hidden;
  border-radius:38px;background:var(--line);
  border:10px solid var(--fg);box-shadow:-18px 26px 60px -22px rgba(0,0,0,.55);
}
.viewport{position:relative;flex:1;overflow:hidden;background:#fff}
.viewport img{width:100%;display:block}
/* The load sweep is inert in a still render and driven by the motion sheet. */
.sweep{
  position:absolute;left:0;top:0;height:3px;width:100%;background:var(--accent);
  transform:scaleX(0);transform-origin:0 50%;opacity:0;
}

/* ---- tiles ---- */
/* Every third tile takes the accent, so the wall has a rhythm instead of a
   highlighted first item that looks like a selected state. */
.tiles{
  display:flex;flex-wrap:wrap;gap:16px;margin-top:auto;padding-top:48px;
  align-content:flex-end;
}
.tiles span{
  border:1.5px solid var(--line);border-radius:22px;padding:22px 34px;
  font-size:38px;font-weight:500;color:var(--fg);letter-spacing:-.01em;
}
/* Every third chip is filled rather than outlined, so the row has a rhythm
   instead of one highlighted item that reads as a selected state. */
.tiles span:nth-child(3n+2){background:var(--accent);border-color:var(--accent);color:var(--bg)}

/* ---- statement ---- */
.statement{justify-content:center}
.quote{
  font-family:${t.type.display},Georgia,serif;font-style:italic;font-weight:400;
  font-size:104px;line-height:1.06;letter-spacing:-.02em;
}
.attr{margin-top:44px;font-size:28px;color:var(--dim);opacity:.75;letter-spacing:.08em;text-transform:uppercase}

/* ---- cta ---- */
.cta{justify-content:center}
.tags{display:flex;flex-wrap:wrap;gap:14px;margin-top:52px}
.pill{
  border:1.5px solid var(--accent);border-radius:999px;padding:12px 28px;
  font-size:27px;font-weight:500;color:var(--fg);
}
/* One filled pill gives the row a head, so it reads as a menu and not a list. */
.pill:first-child{background:var(--accent);color:var(--bg);border-color:var(--accent)}
.contact{margin-top:auto;padding-top:48px}
.cnote{font-size:22px;color:var(--dim);margin-bottom:8px}
.caddr{font-size:34px;font-weight:600;letter-spacing:-.01em}

/* ---- watermark ---- */
.wm{justify-content:flex-end;position:relative;z-index:2;opacity:.9}
.wm svg{width:34px;height:34px}
.wm .bname{font-size:29px;font-weight:700}
.cover .wm,.cta .wm{opacity:1}
`;
}
