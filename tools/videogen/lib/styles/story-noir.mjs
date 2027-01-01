/**
 * Style: story-noir
 *
 * Built for vertical second-person short stories on TikTok and Reels, from a
 * frame-level teardown of a reference video that did 117.7K likes (GGRS,
 * "THE LAST WOMEN", 2026-12-16). Three findings from that teardown drive
 * everything here:
 *
 * 1. There were NO hard cuts in the reference - scene detection found zero
 *    transitions above threshold across the whole film. Attention is held by
 *    counters, clocks and text arriving, not by cutting. So the motion grammar
 *    below is about arrival, and scenes cross-fade rather than snap.
 *
 * 2. The hook is a NUMBER, not an illustration. The reference opened on a
 *    population counter falling 3,539,757,136 -> 516,832 in about 1.3 seconds.
 *    The `counter` visual exists to do exactly that, which is why it counts
 *    from an arbitrary start rather than from zero.
 *
 * 3. The tension props are all graphic, not drawn: a countdown clock, a wanted
 *    poster with a ticking reward, a breaking-news banner, a route map. That is
 *    the whole reason this style is reachable without paying an image model -
 *    the illustrated character carried maybe a third of the reference's frames
 *    and was the least interesting third.
 *
 * Captions are burned in, ALL CAPS, two to four words, with the key noun in
 * red, because that is what the reference did on every single frame.
 */
export const name = 'story-noir';

export const tokens = {
  bg: '#06070b',
  bgLift: '#10131c',
  bgCard: '#161a26',
  rule: '#2b3244',
  ink: '#ffffff',
  inkDim: '#97a1b7',
  accent: '#ff2b3d',       // the emphasis red from the reference
  accentSoft: 'rgba(255,43,61,0.13)',
  warn: '#ffc53d',
  good: '#32d583',
  sans: "'Inter Display', 'Inter', system-ui, sans-serif",
  mono: "'DejaVu Sans Mono', 'Liberation Mono', monospace",
};

/**
 * Motion grammar. Much faster than a desktop explainer: a viewer decides
 * inside two seconds, so items arrive in about a fifth of the time and travel
 * less. The count is the one slow thing, because watching it move IS the shot.
 */
export const motion = {
  revealStagger: 0.12,
  revealRise: 14,
  revealDur: 0.20,
  sceneFade: 0.14,
  countDur: 1.25,
  ease: (x) => 1 - Math.pow(1 - x, 4),  // quartic: arrives fast, lands soft
};

/*
 * Safe area. TikTok and Reels paint their own UI over the frame: roughly the
 * bottom 340px (username, caption, music) and the right 190px (the button
 * rail) of a 1080x1920 export. Content sits inside that; captions sit at 64%
 * height, clear of both, and the content block is sized to come down to meet
 * them rather than float in the middle of the frame.
 */
export const css = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;overflow:hidden;background:${tokens.bg}}
body{font-family:${tokens.sans};color:${tokens.ink};
  -webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
#stage{position:relative;width:100%;height:100%;
  background:
    radial-gradient(135% 58% at 50% 2%, #1b2336 0%, #0a0d15 55%, ${tokens.bg} 100%),
    ${tokens.bg}}
/* A faint full-bleed grid keeps the frame from reading as dead black, which
   is what an illustration was doing in the reference. */
#stage::before{content:'';position:absolute;inset:0;pointer-events:none;
  background:
    linear-gradient(rgba(255,255,255,.022) 1px, transparent 1px) 0 0/100% 72px,
    linear-gradient(90deg, rgba(255,255,255,.022) 1px, transparent 1px) 0 0/72px 100%;
  mask-image:radial-gradient(85% 55% at 50% 34%, #000 0%, transparent 100%)}
.scene{position:absolute;inset:0;display:none;padding:150px 70px 770px;z-index:1}
.scene.on{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;
  text-align:center}
.item{opacity:0;will-change:transform,opacity}

/* ---- shared furniture ---- */
.slabel{font-size:33px;letter-spacing:.24em;text-transform:uppercase;
  color:${tokens.inkDim};font-weight:800;margin-bottom:36px}
.sfoot{font-size:34px;color:${tokens.inkDim};margin-top:42px;line-height:1.45;
  max-width:24ch;font-weight:500}

/* ---- counter: the hook ---- */
.countwrap{display:flex;align-items:baseline;justify-content:center;gap:10px}
.count{font-size:168px;font-weight:900;letter-spacing:-.04em;line-height:1;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.count.c-mid{font-size:126px}
.count.c-long{font-size:92px;letter-spacing:-.035em}
.count.red{color:${tokens.accent};text-shadow:0 0 70px rgba(255,43,61,.45)}
.count.warn{color:${tokens.warn};text-shadow:0 0 70px rgba(255,197,61,.35)}
.countdelta{font-size:46px;font-weight:800;margin-top:40px;letter-spacing:-.01em}
.countdelta.up{color:${tokens.good}}
.countdelta.down{color:${tokens.accent}}

/* ---- clock ---- */
.clockring{width:620px;height:620px;border-radius:50%;
  border:16px solid ${tokens.rule};display:flex;flex-direction:column;
  align-items:center;justify-content:center;position:relative;
  background:radial-gradient(circle at 50% 50%, rgba(255,43,61,.10), transparent 62%);
  box-shadow:0 0 120px rgba(255,43,61,.16) inset, 0 0 70px rgba(255,43,61,.10)}
.clockring .ctime{font-size:112px;font-weight:900;letter-spacing:-.03em;
  font-variant-numeric:tabular-nums;color:${tokens.accent}}
.clockring .ctag{font-size:29px;letter-spacing:.24em;text-transform:uppercase;
  color:${tokens.inkDim};font-weight:800;margin-bottom:18px}

/* ---- doc: receipt, poster, record ---- */
.doc{width:100%;max-width:930px;background:${tokens.bgCard};
  border:2px solid ${tokens.rule};border-radius:28px;overflow:hidden;text-align:left;
  box-shadow:0 40px 90px rgba(0,0,0,.6)}
.doc .dhead{background:${tokens.bgLift};border-bottom:2px solid ${tokens.rule};
  padding:32px 44px;font-size:32px;letter-spacing:.2em;text-transform:uppercase;
  font-weight:800;color:${tokens.inkDim};display:flex;justify-content:space-between}
.doc .drow{display:flex;justify-content:space-between;align-items:flex-start;gap:34px;
  padding:34px 44px;border-bottom:1px solid ${tokens.rule}}
.doc .drow:last-child{border-bottom:0}
.doc .dk{font-size:30px;letter-spacing:.16em;text-transform:uppercase;
  color:${tokens.inkDim};font-weight:800;flex:none;padding-top:8px}
.doc .dv{font-size:46px;font-weight:800;text-align:right;line-height:1.26}
.doc .drow.alert{background:${tokens.accentSoft}}
.doc .drow.alert .dv{color:${tokens.accent}}
.dstamp{margin-top:44px;display:inline-block;border:5px solid ${tokens.accent};
  color:${tokens.accent};font-size:48px;font-weight:900;letter-spacing:.14em;
  padding:16px 36px;border-radius:12px;transform:rotate(-7deg)}

/* ---- news ---- */
.news{width:100%;max-width:930px;text-align:left}
.newsbar{display:flex;align-items:center;gap:24px;margin-bottom:34px}
.newsbadge{background:${tokens.accent};color:#fff;font-size:31px;font-weight:900;
  letter-spacing:.18em;padding:13px 26px;border-radius:8px}
.newslive{font-size:31px;font-weight:800;color:${tokens.inkDim};
  letter-spacing:.14em;font-variant-numeric:tabular-nums}
.newshead{font-size:86px;font-weight:900;line-height:1.08;letter-spacing:-.028em}
.newsticker{margin-top:38px;border-top:2px solid ${tokens.rule};padding-top:28px;
  font-size:34px;color:${tokens.inkDim};font-weight:600;line-height:1.45}

/* ---- chat ---- */
.chat{width:100%;max-width:880px;text-align:left}
.chatwho{font-size:33px;letter-spacing:.18em;text-transform:uppercase;
  color:${tokens.inkDim};font-weight:800;margin-bottom:38px;text-align:center}
.bub{background:${tokens.bgCard};border:2px solid ${tokens.rule};
  border-radius:34px 34px 34px 8px;padding:32px 40px;font-size:48px;
  font-weight:650;line-height:1.3;margin-bottom:26px;max-width:86%}
.bub.me{margin-left:auto;border-radius:34px 34px 8px 34px;
  background:${tokens.bgLift};color:${tokens.inkDim}}
.bub.hot{border-color:${tokens.accent};color:${tokens.accent};font-weight:800;
  box-shadow:0 0 60px rgba(255,43,61,.22)}

/* ---- map ---- */
/* Reads as a radar sweep rather than a blank grid: an empty dark rectangle
   did not earn its four seconds on screen. Rings are centred on the live pin
   at 46%/61%, which is where the script puts the origin. */
.map{width:880px;height:740px;border-radius:30px;border:2px solid ${tokens.rule};
  position:relative;overflow:hidden;
  background:
    repeating-radial-gradient(circle at 46% 61%,
      transparent 0 92px, rgba(255,43,61,.22) 92px 94px, transparent 94px 96px),
    linear-gradient(rgba(140,162,205,.20) 1px, transparent 1px) 0 0/74px 74px,
    linear-gradient(90deg, rgba(140,162,205,.20) 1px, transparent 1px) 0 0/74px 74px,
    radial-gradient(70% 60% at 46% 61%, #1d2740 0%, #0a0e18 100%)}
/* Crosshair through the live pin. */
.map::after{content:'';position:absolute;inset:0;pointer-events:none;
  background:
    linear-gradient(rgba(255,43,61,.30) 2px, transparent 2px),
    linear-gradient(90deg, rgba(255,43,61,.30) 2px, transparent 2px);
  background-size:100% 100%, 100% 100%;
  background-position:0 61%, 46% 0;
  background-repeat:no-repeat}
.pin{position:absolute;width:34px;height:34px;border-radius:50%;
  background:${tokens.accent};transform:translate(-50%,-50%);z-index:2;
  box-shadow:0 0 0 14px rgba(255,43,61,.22), 0 0 60px rgba(255,43,61,.75)}
.pin.dim{background:#7f8aa3;width:20px;height:20px;
  box-shadow:0 0 0 8px rgba(141,151,173,.12)}
.pinlabel{position:absolute;transform:translate(-50%,-50%);z-index:3;
  font-size:31px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;
  color:${tokens.ink};text-shadow:0 2px 16px #000, 0 0 6px #000;white-space:nowrap}

/* ---- headline / plain ---- */
.hl{font-size:108px;font-weight:900;line-height:1.06;letter-spacing:-.032em;max-width:13ch}
.hl .red{color:${tokens.accent};text-shadow:0 0 60px rgba(255,43,61,.35)}

/* ---- end card ---- */
.endwrap .part{font-size:36px;letter-spacing:.3em;text-transform:uppercase;
  color:${tokens.inkDim};font-weight:800;margin-bottom:34px}
.endwrap h2{font-size:100px;font-weight:900;line-height:1.05;letter-spacing:-.03em;
  max-width:13ch}
.endwrap h2 .red{color:${tokens.accent}}
.endcta{margin-top:60px;border:4px solid ${tokens.accent};color:${tokens.accent};
  font-size:46px;font-weight:900;letter-spacing:.1em;padding:24px 50px;
  border-radius:999px;display:inline-block}

/* ---- burned-in captions ----
   ALL CAPS, 2-4 words, heavy outline, key noun in red: copied from the
   reference, which carried one on essentially every frame. At 64% height,
   above the platform's own caption furniture. */
#caps{position:absolute;left:0;right:0;top:64%;display:flex;justify-content:center;
  padding:0 80px;pointer-events:none;z-index:5}
#caps .cap{font-size:84px;font-weight:900;line-height:1.1;letter-spacing:-.022em;
  text-transform:uppercase;text-align:center;max-width:15ch;
  text-shadow:
     0 0 3px #000, 0 0 3px #000,
     5px 5px 0 #000, -5px 5px 0 #000, 5px -5px 0 #000, -5px -5px 0 #000,
     0 7px 30px rgba(0,0,0,.9)}
#caps .cap em{font-style:normal;color:${tokens.accent}}

/* The platform draws its own progress. Ours would read as clutter. */
#prog{display:none}
`;
