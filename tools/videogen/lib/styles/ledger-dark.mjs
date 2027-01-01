/**
 * Style: ledger-dark
 *
 * A style here is three things, and nothing else: a token set, a stylesheet,
 * and a motion grammar. The pipeline never knows what a video looks like, so a
 * second style is a second file - not a second pipeline.
 *
 * This one is built for freight, trades and money: dark ground, one amber
 * accent, tabular numerals, and movement that settles rather than bounces.
 * Industrial rather than startup.
 */
export const name = 'ledger-dark';

export const tokens = {
  bg: '#0d1117',
  bgLift: '#161b22',
  rule: '#30363d',
  ink: '#e6edf3',
  inkDim: '#8b949e',
  accent: '#f0a500',
  accentSoft: 'rgba(240,165,0,0.14)',
  good: '#3fb950',
  bad: '#f85149',
  sans: "'DejaVu Sans', 'Liberation Sans', system-ui, sans-serif",
  mono: "'DejaVu Sans Mono', 'Liberation Mono', monospace",
};

/** Motion grammar: how this style moves. Durations in seconds. */
export const motion = {
  revealStagger: 0.28,  // gap between successive items appearing
  revealRise: 26,       // px an item travels as it appears
  revealDur: 0.5,       // how long one item takes to settle
  sceneFade: 0.35,      // cross-fade at a scene boundary
  countDur: 0.9,        // how long a number takes to count up
  ease: (x) => 1 - Math.pow(1 - x, 3), // easeOutCubic - settles, never overshoots
};

export const css = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%;overflow:hidden;background:${tokens.bg}}
body{font-family:${tokens.sans};color:${tokens.ink};
  -webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
#stage{position:relative;width:100%;height:100%}
.scene{position:absolute;inset:0;display:none;padding:96px 120px}
.scene.on{display:flex;flex-direction:column;justify-content:center}
.item{opacity:0;will-change:transform,opacity}

/* A thin accent rule is this style's signature: it anchors every scene. */
.kicker{display:flex;align-items:center;gap:18px;margin-bottom:34px}
.kicker .bar{width:54px;height:4px;background:${tokens.accent};flex:none}
.kicker .txt{font-size:26px;letter-spacing:.17em;text-transform:uppercase;
  color:${tokens.accent};font-weight:700}

h1{font-size:92px;line-height:1.06;font-weight:800;letter-spacing:-.02em;max-width:17ch}
h2{font-size:64px;line-height:1.14;font-weight:750;letter-spacing:-.015em;max-width:20ch}
.sub{font-size:36px;line-height:1.42;color:${tokens.inkDim};max-width:30ch;margin-top:30px}

ul{list-style:none;margin-top:16px}
li{display:flex;gap:26px;align-items:flex-start;font-size:40px;line-height:1.36;
  margin:26px 0;max-width:26ch}
li .dot{color:${tokens.accent};font-family:${tokens.mono};font-size:34px;
  padding-top:5px;flex:none;font-weight:700}

.statwrap{display:flex;align-items:baseline;gap:30px}
.stat{font-family:${tokens.mono};font-size:190px;font-weight:700;color:${tokens.accent};
  font-variant-numeric:tabular-nums;letter-spacing:-.03em;line-height:1}
.statunit{font-size:56px;color:${tokens.inkDim};font-weight:600}
.statnote{font-size:34px;color:${tokens.inkDim};margin-top:28px;max-width:28ch;line-height:1.4}

table{width:100%;border-collapse:collapse;margin-top:12px;font-size:36px}
th{text-align:left;font-size:25px;letter-spacing:.13em;text-transform:uppercase;
  color:${tokens.inkDim};padding:0 0 20px;font-weight:700;border-bottom:2px solid ${tokens.rule}}
td{padding:22px 0;border-bottom:1px solid ${tokens.rule};font-variant-numeric:tabular-nums}
td.num,th.num{text-align:right;font-family:${tokens.mono}}
tr.hi td{color:${tokens.accent};font-weight:700}

.cols{display:grid;grid-template-columns:1fr 1fr;gap:70px;margin-top:20px}
.col{background:${tokens.bgLift};border:1px solid ${tokens.rule};border-radius:16px;padding:44px}
.col h3{font-size:30px;letter-spacing:.11em;text-transform:uppercase;
  color:${tokens.inkDim};margin-bottom:26px;font-weight:700}
.col .big{font-family:${tokens.mono};font-size:88px;font-weight:700;
  font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.col.win{border-color:${tokens.accent};background:${tokens.accentSoft}}
.col.win .big{color:${tokens.accent}}
.col p{font-size:30px;color:${tokens.inkDim};margin-top:20px;line-height:1.4}

.quote{font-size:52px;line-height:1.34;font-weight:650;max-width:22ch;
  border-left:5px solid ${tokens.accent};padding-left:40px}

.endwrap{align-items:center;justify-content:center;text-align:center}
.endwrap h2{max-width:24ch}
.endurl{font-family:${tokens.mono};font-size:38px;color:${tokens.accent};
  margin-top:40px;letter-spacing:.01em}

/* Fixed furniture: a progress hairline, so a long explainer reads as finite. */
#prog{position:absolute;left:0;bottom:0;height:5px;background:${tokens.accent};width:0}
`;
