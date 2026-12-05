/**
 * The marketing site, generated from the same tokens as the carousels.
 *
 * Plain static HTML on purpose. It has to be uploadable to the existing
 * Webhouse hosting with nothing running behind it, and a brochure site that
 * needs a Node process to serve four sections is a liability, not a feature.
 *
 * Every colour and face comes from src/lib/brand, so a change to the palette
 * moves the site and the daily posts together. That is the whole argument for
 * keeping them in one repository.
 */

import { surfaceAt, type Theme } from '../lib/brand/tokens';
import { markSvg, type MarkId } from '../lib/brand/logo';
import type { Service, SiteContent, Featured } from './content';

function esc(s: string): string {
  return s
    .replace(/(\w)'(\w)/g, '$1’$2')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const br = (s: string) => esc(s).split('\n').join('<br>');

function serviceBlock(s: Service, t: Theme): string {
  return `<article class="svc">
    <div class="svc-n"><span class="ghost">${s.n[0]}</span><span class="live">${s.n.slice(1)}</span></div>
    <h3 class="svc-t">${esc(s.title)}${s.tail ? `<em>${esc(s.tail)}</em>` : ''}</h3>
    <p class="svc-b">${esc(s.body)}</p>
    <ul class="svc-p">${s.points.map((p) => `<li><span>&#8594;</span>${esc(p)}</li>`).join('')}</ul>
  </article>`;
}

/**
 * Work tiles. Until real photographs arrive these are labelled frames rather
 * than stock: a placeholder that admits what it is cannot be mistaken for a
 * finished page and shipped by accident.
 */
/**
 * The work grid.
 *
 * Spans rather than a fixed three columns, because the number of photographs
 * changes and a row that ends one short leaves a hole in the page. Six go
 * three-up, five go three then two, four go two-up - the last row is always
 * full, and the wider tiles get a wider crop instead of a taller one.
 */
const TILE_SPANS: Record<number, number[]> = {
  1: [6],
  2: [3, 3],
  3: [2, 2, 2],
  4: [3, 3, 3, 3],
  5: [2, 2, 2, 3, 3],
  6: [2, 2, 2, 2, 2, 2],
};

/**
 * The one real job, above the grid.
 *
 * A muted looping video rather than a still: the work is motion, and a frozen
 * frame of a night ride is a dark rectangle. The poster attribute carries a
 * real frame so the block is never empty while the video loads, and the
 * `<video>` falls back to that image where autoplay is refused.
 */
function featuredWork(f: Featured, media: { video: string; poster: string }): string {
  return `<figure class="feature">
  <video autoplay muted loop playsinline preload="metadata" poster="${esc(media.poster)}">
    <source src="${esc(media.video)}" type="video/mp4">
    <img src="${esc(media.poster)}" alt="">
  </video>
  <figcaption class="feature-cap">
    <strong>${esc(f.client)}</strong>
    <span>${esc(f.what)}${f.role ? ` &middot; ${esc(f.role)}` : ''}</span>
    <a href="${esc(f.href)}" target="_blank" rel="noopener">Watch &#8594;</a>
  </figcaption>
</figure>`;
}

function workTiles(images: string[]): string {
  if (images.length === 0) {
    return `<div class="tiles">${Array.from({ length: 6 }, (_, i) =>
      `<figure class="tile w2 empty"><span>Photograph ${i + 1}</span></figure>`).join('')}</div>`;
  }
  const take = images.slice(0, 6);
  const spans = TILE_SPANS[take.length] ?? TILE_SPANS[6];
  return `<div class="tiles">${take
    .map(
      (src, i) =>
        `<figure class="tile w${spans[i]}"><img src="${esc(src)}" alt="" loading="lazy"></figure>`,
    )
    .join('')}</div>`;
}

export function siteHtml(
  c: SiteContent,
  t: Theme,
  opts: {
    fontCss: string;
    mark: MarkId;
    workImages?: string[];
    featuredMedia?: { video: string; poster: string };
  },
): string {
  const hero = surfaceAt(t, 0);   // ultramarine
  const bone = surfaceAt(t, 1);
  const ink = surfaceAt(t, 2);
  const clay = surfaceAt(t, 3);   // terracotta
  const sand = surfaceAt(t, 4);

  const vars = (p: string, s: ReturnType<typeof surfaceAt>) =>
    `--${p}-bg:${s.bg};--${p}-fg:${s.fg};--${p}-dim:${s.dim};--${p}-line:${s.line};--${p}-accent:${s.accent};`;

  return `<!doctype html>
<html lang="${c.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.description)}">
<meta property="og:title" content="${esc(c.title)}">
<meta property="og:description" content="${esc(c.description)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="${hero.bg}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(markSvg(hero.bg, opts.mark))}">
<style>
${opts.fontCss}
:root{
  ${vars('hero', hero)} ${vars('bone', bone)} ${vars('ink', ink)}
  ${vars('clay', clay)} ${vars('sand', sand)}
  --sans:${t.type.sans},system-ui,-apple-system,sans-serif;
  --display:${t.type.display},Georgia,serif;
  --pad:clamp(20px,5vw,80px);
}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:var(--sans);background:var(--bone-bg);color:var(--bone-fg);
     -webkit-font-smoothing:antialiased;overflow-x:hidden}
img{display:block;max-width:100%}
a{color:inherit}

/* The same construction grid the slides carry. */
.ruled{position:relative}
.ruled::before{
  content:'';position:absolute;inset:0;pointer-events:none;opacity:.45;
  background-image:
    repeating-linear-gradient(to right,currentColor 0 1px,transparent 1px 12.5%),
    repeating-linear-gradient(to bottom,currentColor 0 1px,transparent 1px 180px);
  color:var(--line,currentColor);
  mask-image:linear-gradient(to bottom,transparent,#000 10%,#000 90%,transparent);
}

section{padding:clamp(64px,9vw,140px) var(--pad)}
.slab{font-weight:${t.type.headlineWeight};letter-spacing:${t.type.headlineTracking}em;
      line-height:.86;text-transform:uppercase}
.kicker{font-size:14px;letter-spacing:.16em;text-transform:uppercase;opacity:.65;margin-bottom:28px}

/* ---------- header ---------- */
header{position:absolute;top:0;left:0;right:0;z-index:10;display:flex;
       align-items:center;justify-content:space-between;
       padding:28px var(--pad);color:var(--hero-fg)}
.lock{display:flex;align-items:center;gap:11px;font-weight:700;letter-spacing:-.025em;font-size:19px}
.lock svg{width:22px;height:22px}
.lock em{font-style:normal;font-weight:400;opacity:.72}
nav{display:flex;gap:26px;font-size:15px}
nav a{text-decoration:none;opacity:.8}
nav a:hover{opacity:1;text-decoration:underline;text-underline-offset:4px}
@media(max-width:720px){nav{display:none}}

/* ---------- hero ---------- */
.hero{background:var(--hero-bg);color:var(--hero-fg);--line:var(--hero-line);
      min-height:min(100svh,980px);display:flex;flex-direction:column;
      justify-content:center;padding-top:140px}
.hero .eyebrow{font-family:var(--display);font-style:italic;
               font-size:clamp(34px,6.5vw,86px);line-height:1;opacity:.9}
.hero h1{font-size:clamp(58px,15.5vw,230px);margin:.04em 0 0}
.hero p{margin-top:clamp(26px,3.2vw,44px);max-width:48ch;
        font-size:clamp(16px,1.55vw,23px);line-height:1.5;color:var(--hero-dim)}
.scroll{margin-top:auto;padding-top:56px;font-size:13px;letter-spacing:.16em;
        text-transform:uppercase;opacity:.65}

/* ---------- services ---------- */
.build{background:var(--bone-bg);color:var(--bone-fg);--line:var(--bone-line)}
.svcs{display:grid;grid-template-columns:repeat(2,1fr);gap:clamp(36px,5vw,72px)}
@media(max-width:860px){.svcs{grid-template-columns:1fr}}
.svc-n{font-size:clamp(40px,4.6vw,64px);font-weight:${t.type.headlineWeight};
       letter-spacing:-.04em;line-height:1;margin-bottom:14px}
.svc-n .ghost{opacity:.2}
.svc-n .live{color:var(--bone-accent)}
.svc-t{font-size:clamp(38px,5.4vw,74px);font-weight:${t.type.headlineWeight};
       letter-spacing:${t.type.headlineTracking}em;line-height:.9;text-transform:uppercase}
.svc-t em{font-family:var(--display);font-style:italic;font-weight:400;text-transform:none;
          font-size:.55em;margin-left:.1em;color:var(--bone-accent)}
.svc-b{margin-top:18px;font-size:clamp(15px,1.3vw,19px);line-height:1.55;color:var(--bone-dim);max-width:42ch}
.svc-p{list-style:none;margin-top:22px;display:grid;gap:9px}
.svc-p li{display:flex;gap:11px;font-size:clamp(14px,1.15vw,17px)}
.svc-p span{color:var(--bone-accent)}

/* ---------- credentials rail ---------- */
.creds{background:var(--ink-bg);color:var(--ink-fg);padding:0;overflow:hidden}
.creds-rail{display:flex;gap:clamp(28px,5vw,72px);align-items:center;
            padding:26px var(--pad);flex-wrap:wrap;
            font-size:clamp(13px,1.15vw,17px);letter-spacing:.14em;
            text-transform:uppercase;color:var(--ink-dim)}

/* ---------- process ---------- */
.how{background:var(--sand-bg);color:var(--sand-fg);--line:var(--sand-line)}
.how h2{font-size:clamp(46px,10vw,150px)}
.steps{list-style:none;margin-top:clamp(36px,5vw,64px);
       display:grid;grid-template-columns:repeat(2,1fr);gap:clamp(30px,4vw,56px)}
@media(max-width:860px){.steps{grid-template-columns:1fr}}
.steps .sn{font-size:clamp(32px,3.6vw,52px);font-weight:${t.type.headlineWeight};
           letter-spacing:-.04em;line-height:1;display:block}
.steps .sn{color:var(--sand-accent)}
/* Ghost zero, live digit, exactly as the slides number themselves. */
.steps .sn em{font-style:normal;color:var(--sand-fg);opacity:.22}
.steps h3{margin-top:10px;font-size:clamp(24px,2.6vw,36px);font-weight:700;letter-spacing:-.02em}
.steps p{margin-top:10px;font-size:clamp(15px,1.3vw,18px);line-height:1.55;
         color:var(--sand-dim);max-width:44ch}

/* ---------- statement ---------- */
.say{background:var(--clay-bg);color:var(--clay-fg);--line:var(--clay-line);text-align:left}
.say blockquote{font-family:var(--display);font-style:italic;
                font-size:clamp(32px,5.6vw,86px);line-height:1.07;letter-spacing:-.02em}
.say cite{display:block;margin-top:34px;font-style:normal;font-size:14px;
          letter-spacing:.16em;text-transform:uppercase;opacity:.7}

/* ---------- work ---------- */
.work{background:var(--ink-bg);color:var(--ink-fg);--line:var(--ink-line)}
.work h2{font-size:clamp(46px,10vw,150px)}
.work .note{margin-top:22px;max-width:52ch;font-size:clamp(15px,1.3vw,19px);
            line-height:1.55;color:var(--ink-dim)}
/* Fixed counts, not auto-fit: six tiles on an auto-fit grid resolve to four
   and two at desktop width, which leaves two orphans and a hole. */
.feature{margin-top:clamp(38px,5vw,70px)}
.feature video,.feature img{
  width:100%;display:block;aspect-ratio:16/9;object-fit:cover;
  border-radius:18px;background:var(--ink-line);
}
.feature-cap{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 20px;margin-top:20px}
.feature-cap strong{font-size:clamp(22px,2.6vw,34px);letter-spacing:-.025em}
.feature-cap span{color:var(--ink-dim);font-size:clamp(14px,1.4vw,18px)}
.grid-note{margin-top:clamp(40px,4.4vw,64px)}
.feature-cap a{
  margin-left:auto;color:var(--accent);text-decoration:none;font-weight:500;
  font-size:clamp(14px,1.4vw,18px);
}
/* The grid is the supporting cast once there is a real job above it. */
.tiles{margin-top:clamp(22px,2.6vw,36px);display:grid;
       grid-template-columns:repeat(6,1fr);gap:14px}
.w2{grid-column:span 2;aspect-ratio:4/5}
.w3{grid-column:span 3;aspect-ratio:4/3}
.w6{grid-column:span 6;aspect-ratio:16/9}
/* Below the desktop width every tile is half the row, so the spans stop
   mattering and the shapes agree again. */
@media(max-width:1000px){.w2,.w3,.w6{grid-column:span 3;aspect-ratio:4/5}}
/* Two columns stay, even on a phone: six 4:5 tiles stacked full width made
   the work section four screens of mostly nothing. */
@media(max-width:380px){.w2,.w3,.w6{grid-column:span 6}}
.tile{border-radius:16px;overflow:hidden;background:var(--ink-line)}
.tile img{width:100%;height:100%;object-fit:cover}
.tile.empty{display:grid;place-items:center;color:var(--ink-dim);font-size:14px;
            letter-spacing:.1em;text-transform:uppercase;
            border:1px dashed var(--ink-line);background:transparent}

/* ---------- contact ---------- */
.contact{background:var(--hero-bg);color:var(--hero-fg);--line:var(--hero-line)}
.contact .eyebrow{font-family:var(--display);font-style:italic;
                  font-size:clamp(28px,5vw,70px);line-height:1;opacity:.92}
.contact h2{font-size:clamp(52px,14vw,215px);margin-top:.03em}
.pills{display:flex;flex-wrap:wrap;gap:11px;margin-top:clamp(30px,3.6vw,48px)}
.pills span{border:1.5px solid var(--hero-accent);border-radius:999px;
            padding:9px 22px;font-size:clamp(13px,1.1vw,16px)}
.pills span:first-child{background:var(--hero-accent);color:var(--hero-bg)}
.mail{display:inline-block;margin-top:clamp(34px,4vw,56px);
      font-size:clamp(20px,3vw,44px);font-weight:700;letter-spacing:-.025em;
      text-decoration:none;border-bottom:3px solid currentColor;padding-bottom:4px}
.mail:hover{opacity:.8}
.contact .note{margin-top:14px;font-size:15px;color:var(--hero-dim)}

/* ---------- footer ---------- */
footer{background:var(--sand-bg);color:var(--sand-fg);padding:52px var(--pad);
       display:flex;flex-wrap:wrap;gap:22px;justify-content:space-between;
       font-size:14px;line-height:1.6}
footer .co{font-weight:600}
footer .meta{color:var(--sand-dim)}
footer a{text-decoration:none;border-bottom:1px solid currentColor}
</style>
</head>
<body>

<header>
  <span class="lock">${markSvg(hero.fg, opts.mark)} Friedmann <em>Media</em></span>
  <nav>${c.nav.map((n) => `<a href="${esc(n.href)}">${esc(n.label)}</a>`).join('')}</nav>
</header>

<section class="hero ruled">
  <p class="eyebrow">${esc(c.hero.eyebrow)}</p>
  <h1 class="slab">${br(c.hero.headline)}</h1>
  <p>${esc(c.hero.sub)}</p>
  <p class="scroll">Scroll &#8595;</p>
</section>

<section class="build ruled" id="build">
  <p class="kicker">${esc(c.services.kicker)}</p>
  <div class="svcs">${c.services.items.map((s) => serviceBlock(s, t)).join('')}</div>
</section>

${
  // No rail rather than an empty one. A client list is the easiest thing on a
  // site to fill with names nobody agreed to, so it only exists when it has
  // something in it.
  c.credentials.seenInPortfolio.length
    ? `<section class="creds">
  <div class="creds-rail">
    ${c.credentials.seenInPortfolio.map((n) => `<span>${esc(n)}</span>`).join('')}
  </div>
</section>`
    : ''
}

<section class="say ruled">
  <blockquote>${br(c.statement.quote)}</blockquote>
  <cite>${esc(c.statement.attribution)}</cite>
</section>

<section class="how ruled" id="how">
  <p class="kicker">${esc(c.process.kicker)}</p>
  <h2 class="slab">${br(c.process.headline)}</h2>
  <ol class="steps">
    ${c.process.steps.map((st) => `<li>
      <span class="sn"><em>${st.n[0]}</em>${st.n.slice(1)}</span>
      <h3>${esc(st.title)}</h3>
      <p>${esc(st.body)}</p>
    </li>`).join('')}
  </ol>
</section>

<section class="work ruled" id="work">
  <p class="kicker">${esc(c.work.kicker)}</p>
  <h2 class="slab">${br(c.work.headline)}</h2>
  ${c.work.featured && opts.featuredMedia ? featuredWork(c.work.featured, opts.featuredMedia) : ''}
  <p class="note grid-note">${esc(c.work.note)}</p>
  ${workTiles(opts.workImages ?? [])}
</section>

<section class="contact ruled" id="contact">
  <p class="eyebrow">${esc(c.contact.eyebrow)}</p>
  <h2 class="slab">${br(c.contact.headline)}</h2>
  <div class="pills">${c.contact.tags.map((x) => `<span>${esc(x)}</span>`).join('')}</div>
  <a class="mail" href="mailto:${esc(c.contact.email)}">${esc(c.contact.email)}</a>
  <p class="note">${esc(c.contact.note)}</p>
</section>

<footer>
  <span class="co">${esc(c.footer.company)}</span>
  <span class="meta">${esc(c.footer.address)}</span>
  <span class="meta">${c.footer.lines.map((l) => `<a href="https://${esc(l)}">${esc(l)}</a>`).join(' &middot; ')}</span>
</footer>

</body></html>`;
}
