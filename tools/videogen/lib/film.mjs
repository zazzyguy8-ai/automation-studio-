/**
 * Builds the film: one self-contained HTML page exposing renderFrame(t).
 *
 * Nothing here animates by itself. There is no CSS transition and no
 * requestAnimationFrame anywhere, because the capture step scrubs time by hand:
 * renderFrame(4.5) must paint exactly the same pixels whether it is called
 * first or thousandth. Determinism is the whole contract - it is what lets a
 * screenshot loop stand in for a video encoder.
 */

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Each scene type renders to static markup; reveal order is data-driven. */
function sceneMarkup(scene) {
  const v = scene.visual ?? {};
  const kicker = v.kicker
    ? `<div class="item kicker" data-reveal="0"><span class="bar"></span><span class="txt">${esc(v.kicker)}</span></div>`
    : '';
  // Items after the kicker continue its reveal sequence.
  let n = v.kicker ? 1 : 0;
  const item = (html, cls = '') => `<div class="item ${cls}" data-reveal="${n++}">${html}</div>`;

  switch (v.type) {
    case 'title':
      return kicker +
        item(`<h1>${esc(v.text)}</h1>`) +
        (v.sub ? item(`<p class="sub">${esc(v.sub)}</p>`) : '');

    case 'bullets':
      return kicker +
        (v.heading ? item(`<h2>${esc(v.heading)}</h2>`) : '') +
        `<ul>${(v.items ?? [])
          .map((b) => `<li class="item" data-reveal="${n++}"><span class="dot">${esc(b.mark ?? '—')}</span><span>${esc(b.text ?? b)}</span></li>`)
          .join('')}</ul>`;

    case 'stat':
      return kicker +
        item(`<div class="statwrap"><span class="stat" data-count-to="${esc(v.value)}" data-count-prefix="${esc(v.prefix ?? '')}" data-count-decimals="${esc(v.decimals ?? 0)}">0</span>${v.unit ? `<span class="statunit">${esc(v.unit)}</span>` : ''}</div>`) +
        (v.note ? item(`<p class="statnote">${esc(v.note)}</p>`) : '');

    case 'table': {
      const cols = v.columns ?? [];
      const head = `<tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr>`;
      const body = (v.rows ?? [])
        .map((r) => {
          const cells = (r.cells ?? r)
            .map((cell, i) => `<td class="${cols[i]?.num ? 'num' : ''}">${esc(cell)}</td>`)
            .join('');
          return `<tr class="item ${r.highlight ? 'hi' : ''}" data-reveal="${n++}">${cells}</tr>`;
        })
        .join('');
      return kicker +
        (v.heading ? item(`<h2>${esc(v.heading)}</h2>`) : '') +
        `<table><thead class="item" data-reveal="${n++}">${head}</thead><tbody>${body}</tbody></table>`;
    }

    case 'compare':
      return kicker +
        (v.heading ? item(`<h2>${esc(v.heading)}</h2>`) : '') +
        `<div class="cols">${(v.sides ?? [])
          .map((s) => `<div class="col item ${s.win ? 'win' : ''}" data-reveal="${n++}"><h3>${esc(s.label)}</h3><div class="big">${esc(s.value)}</div>${s.note ? `<p>${esc(s.note)}</p>` : ''}</div>`)
          .join('')}</div>`;

    case 'quote':
      return kicker + item(`<blockquote class="quote">${esc(v.text)}</blockquote>`);

    case 'end':
      return item(`<h2>${esc(v.text)}</h2>`) +
        (v.url ? item(`<div class="endurl">${esc(v.url)}</div>`) : '');

    default:
      throw new Error(`Unknown scene visual type: ${JSON.stringify(v.type)}`);
  }
}

/**
 * A thumbnail is just a film of one scene, frozen after everything has
 * appeared. Reusing the same renderer means a thumbnail can never drift away
 * from the video's own look.
 */
export function buildThumbnail({ visual, style, width, height }) {
  const scenes = [{ visual }];
  const timeline = [{ index: 0, start: 0, end: 10, spoken: 0, hold: 10 }];
  // No progress hairline on a still - it would read as a loading bar.
  return buildFilm({ scenes, timeline, total: 10, style, width, height,
    extraCss: '#prog{display:none}' });
}

export function buildFilm({ scenes, timeline, total, style, width, height, extraCss = '' }) {
  const bodies = scenes
    .map((s, i) => {
      // The style sheet can target a scene by type; `end` uses it to centre.
      const type = s.visual?.type ?? 'title';
      const extra = type === 'end' ? ' endwrap' : '';
      return `<section class="scene scene-${type}${extra}" data-i="${i}">${sceneMarkup(s)}</section>`;
    })
    .join('\n');

  // The style's easing is a function, so it travels as source text.
  const easeSrc = style.motion.ease.toString();

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>film</title><style>
${style.css}
#stage{width:${width}px;height:${height}px}
${extraCss}
</style></head>
<body>
<div id="stage">
${bodies}
<div id="prog"></div>
</div>
<script>
const TL = ${JSON.stringify(timeline)};
const TOTAL = ${total};
const M = ${JSON.stringify({
    revealStagger: style.motion.revealStagger,
    revealRise: style.motion.revealRise,
    revealDur: style.motion.revealDur,
    sceneFade: style.motion.sceneFade,
    countDur: style.motion.countDur,
  })};
const ease = ${easeSrc};
const scenes = [...document.querySelectorAll('.scene')];
const prog = document.getElementById('prog');
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;

function fmt(n, decimals) {
  const s = n.toFixed(decimals);
  const [i, f] = s.split('.');
  const grouped = i.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
  return f ? grouped + '.' + f : grouped;
}

window.renderFrame = function (t) {
  // Exactly one scene is visible, chosen by the measured narration timeline.
  let active = 0;
  for (let i = 0; i < TL.length; i++) if (t >= TL[i].start) active = i;

  scenes.forEach((el, i) => {
    const on = i === active;
    el.classList.toggle('on', on);
    if (!on) return;

    const local = t - TL[i].start;
    // The scene itself fades in, so boundaries are cuts with a soft edge
    // rather than hard flashes.
    el.style.opacity = String(clamp01(local / M.sceneFade));

    el.querySelectorAll('.item').forEach((it) => {
      const idx = Number(it.dataset.reveal ?? 0);
      const p = clamp01((local - idx * M.revealStagger) / M.revealDur);
      const e = ease(p);
      it.style.opacity = String(e);
      it.style.transform = 'translateY(' + ((1 - e) * M.revealRise).toFixed(2) + 'px)';
    });

    el.querySelectorAll('[data-count-to]').forEach((n) => {
      const to = Number(n.dataset.countTo);
      const dec = Number(n.dataset.countDecimals || 0);
      const idx = Number(n.closest('.item')?.dataset.reveal ?? 0);
      const p = clamp01((local - idx * M.revealStagger) / M.countDur);
      n.textContent = (n.dataset.countPrefix || '') + fmt(to * ease(p), dec);
    });
  });

  prog.style.width = (clamp01(t / TOTAL) * 100).toFixed(3) + '%';
};
window.renderFrame(0);
</script>
</body></html>`;
}
