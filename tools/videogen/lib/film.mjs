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

    /* ---- vertical story types (see lib/styles/story-noir.mjs) ---- */

    // The hook. Counts between two arbitrary values, not up from zero, because
    // the move itself is the drama: 3,539,757,136 -> 516,832 in 1.3 seconds.
    case 'counter': {
      const tone = v.tone === 'red' ? 'red' : v.tone === 'warn' ? 'warn' : '';
      // Label and number share one reveal index: the number IS the hook, and
      // staggering it behind its own caption costs the opening frames.
      const at0 = n;
      const lab = v.label
        ? `<div class="item slabel" data-reveal="${at0}">${esc(v.label)}</div>`
        : '';
      n = at0;
      // A nine-figure balance at the headline size runs off a 1080px frame and
      // gets clipped, so the size steps down with the widest value the counter
      // will actually display - which can be the start, on a count that falls.
      const shown = (x) => (v.prefix ?? '') +
        Number(x).toLocaleString('en-US', {
          minimumFractionDigits: Number(v.decimals ?? 0),
          maximumFractionDigits: Number(v.decimals ?? 0),
        }) + (v.suffix ?? '');
      const widest = Math.max(shown(v.from ?? 0).length, shown(v.to).length);
      const fit = widest >= 12 ? 'c-long' : widest >= 8 ? 'c-mid' : '';
      return lab +
        item(`<div class="countwrap"><span class="count ${tone} ${fit}"` +
          ` data-count-from="${esc(v.from ?? 0)}" data-count-to="${esc(v.to)}"` +
          ` data-count-prefix="${esc(v.prefix ?? '')}" data-count-suffix="${esc(v.suffix ?? '')}"` +
          ` data-count-decimals="${esc(v.decimals ?? 0)}">0</span></div>`) +
        (v.delta ? item(`<div class="countdelta ${v.deltaDir === 'up' ? 'up' : 'down'}">${esc(v.delta)}</div>`) : '') +
        (v.foot ? item(`<p class="sfoot">${esc(v.foot)}</p>`) : '');
    }

    case 'clock':
      return (v.label ? item(`<div class="slabel">${esc(v.label)}</div>`) : '') +
        item(`<div class="clockring">${v.tag ? `<div class="ctag">${esc(v.tag)}</div>` : ''}` +
          `<div class="ctime" data-count-from="${esc(v.from)}" data-count-to="${esc(v.to)}"` +
          ` data-count-fmt="clock">00:00:00</div></div>`) +
        (v.foot ? item(`<p class="sfoot">${esc(v.foot)}</p>`) : '');

    case 'doc': {
      const rows = (v.rows ?? [])
        .map((r) => `<div class="drow item ${r.alert ? 'alert' : ''}" data-reveal="${n++}">` +
          `<span class="dk">${esc(r.k)}</span><span class="dv">${esc(r.v)}</span></div>`)
        .join('');
      const head = `<div class="dhead"><span>${esc(v.title ?? '')}</span>` +
        `${v.meta ? `<span>${esc(v.meta)}</span>` : ''}</div>`;
      // The card arrives first, then its rows land inside it.
      const card = `<div class="doc item" data-reveal="${n++}">${head}${rows}</div>`;
      return (v.label ? item(`<div class="slabel">${esc(v.label)}</div>`) : '') +
        card +
        (v.stamp ? item(`<div class="dstamp">${esc(v.stamp)}</div>`) : '') +
        (v.foot ? item(`<p class="sfoot">${esc(v.foot)}</p>`) : '');
    }

    case 'news':
      return `<div class="news">` +
        item(`<div class="newsbar"><span class="newsbadge">${esc(v.badge ?? 'BREAKING')}</span>` +
          `<span class="newslive">${esc(v.time ?? '')}</span></div>`) +
        item(`<div class="newshead">${esc(v.headline)}</div>`) +
        (v.ticker ? item(`<div class="newsticker">${esc(v.ticker)}</div>`) : '') +
        `</div>`;

    case 'chat':
      return `<div class="chat">` +
        (v.who ? item(`<div class="chatwho">${esc(v.who)}</div>`) : '') +
        (v.messages ?? [])
          .map((m) => `<div class="bub item ${m.me ? 'me' : ''} ${m.hot ? 'hot' : ''}"` +
            ` data-reveal="${n++}">${esc(m.text ?? m)}</div>`)
          .join('') +
        `</div>`;

    case 'map':
      return (v.label ? item(`<div class="slabel">${esc(v.label)}</div>`) : '') +
        `<div class="map item" data-reveal="${n++}">` +
        (v.pins ?? [])
          .map((p) => {
            const pos = `left:${Number(p.x)}%;top:${Number(p.y)}%`;
            const dot = `<div class="pin ${p.dim ? 'dim' : ''} item" data-reveal="${n++}" style="${pos}"></div>`;
            const lab = p.label
              ? `<div class="pinlabel item" data-reveal="${n++}" style="left:${Number(p.x)}%;top:${Number(p.y) + 7}%">${esc(p.label)}</div>`
              : '';
            return dot + lab;
          })
          .join('') +
        `</div>` +
        (v.foot ? item(`<p class="sfoot">${esc(v.foot)}</p>`) : '');

    // Plain big text. *Asterisks* mark the accent-coloured words - applied
    // after escaping, so the markup cannot come from the data itself.
    case 'headline':
      return (v.label ? item(`<div class="slabel">${esc(v.label)}</div>`) : '') +
        item(`<div class="hl">${esc(v.text).replace(/\*(.+?)\*/g, '<span class="red">$1</span>')}</div>`) +
        (v.foot ? item(`<p class="sfoot">${esc(v.foot)}</p>`) : '');

    case 'endcard':
      return (v.part ? item(`<div class="part">${esc(v.part)}</div>`) : '') +
        item(`<h2>${esc(v.text).replace(/\*(.+?)\*/g, '<span class="red">$1</span>')}</h2>`) +
        (v.cta ? item(`<div class="endcta">${esc(v.cta)}</div>`) : '');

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

export function buildFilm({ scenes, timeline, total, style, width, height, extraCss = '', captionCues = [] }) {
  const bodies = scenes
    .map((s, i) => {
      // The style sheet can target a scene by type; `end` uses it to centre.
      const type = s.visual?.type ?? 'title';
      const extra = type === 'end' || type === 'endcard' ? ' endwrap' : '';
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
<div id="caps"><div class="cap"></div></div>
<div id="prog"></div>
</div>
<script>
const TL = ${JSON.stringify(timeline)};
const CAPS = ${JSON.stringify(captionCues)};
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

/** Seconds as HH:MM:SS, for a countdown that has to read as a real clock. */
function fmtClock(sec) {
  const s = Math.max(0, Math.round(sec));
  const pad = (x) => String(x).padStart(2, '0');
  return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
}

const capBox = document.querySelector('#caps .cap');
let capShown = -2;   // which cue is painted; -1 means "deliberately blank"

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
    // rather than hard flashes. The first scene is exempt: there is nothing to
    // fade from at t=0, and a vertical hook cannot afford to open on black.
    el.style.opacity = i === 0 ? '1' : String(clamp01(local / M.sceneFade));

    el.querySelectorAll('.item').forEach((it) => {
      const idx = Number(it.dataset.reveal ?? 0);
      const p = clamp01((local - idx * M.revealStagger) / M.revealDur);
      const e = ease(p);
      it.style.opacity = String(e);
      it.style.transform = 'translateY(' + ((1 - e) * M.revealRise).toFixed(2) + 'px)';
    });

    el.querySelectorAll('[data-count-to]').forEach((n) => {
      // from defaults to 0, which is what every pre-story scene type assumed.
      const from = Number(n.dataset.countFrom || 0);
      const to = Number(n.dataset.countTo);
      const dec = Number(n.dataset.countDecimals || 0);
      const idx = Number(n.closest('.item')?.dataset.reveal ?? 0);
      const p = clamp01((local - idx * M.revealStagger) / M.countDur);
      const val = from + (to - from) * ease(p);
      n.textContent = n.dataset.countFmt === 'clock'
        ? fmtClock(val)
        : (n.dataset.countPrefix || '') + fmt(val, dec) + (n.dataset.countSuffix || '');
    });
  });

  // Burned-in captions. Index is recomputed from t every frame, so the result
  // does not depend on what order frames are asked for.
  let ci = -1;
  for (let i = 0; i < CAPS.length; i++) {
    if (t >= CAPS[i].start && t < CAPS[i].end) { ci = i; break; }
  }
  if (ci !== capShown) {
    capShown = ci;
    if (ci < 0) {
      capBox.innerHTML = '';
      capBox.style.visibility = 'hidden';
    } else {
      const ce = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      capBox.innerHTML = CAPS[ci].words
        .map((w) => (w.hot ? '<em>' + ce(w.text) + '</em>' : ce(w.text)))
        .join(' ');
      capBox.style.visibility = 'visible';
    }
  }

  prog.style.width = (clamp01(t / TOTAL) * 100).toFixed(3) + '%';
};
window.renderFrame(0);
</script>
</body></html>`;
}
