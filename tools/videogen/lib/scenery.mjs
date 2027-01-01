/**
 * Flat-vector backgrounds for the lyric format.
 *
 * Each scene is one SVG on a 1080x1920 canvas, built in depth order: sky,
 * far skyline, near buildings, ground, props. They are drawn wider than the
 * frame (x from -140 to 1220) so the camera can pan across one without
 * running off the edge of the art.
 *
 * Nothing here animates. Movement in a shot comes from the camera and from
 * the particle layer, which is how the reference gets away with a handful of
 * locations for a whole song.
 */

const OUT = '#1b1220';
const sw = (n) => `stroke="${OUT}" stroke-width="${n}" stroke-linejoin="round"`;

/** Rows of lit windows on a block. Deterministic from x/y, never random. */
function windows(x, y, cols, rows, gap = 52, lit = '#ffd978', dim = '#6d5a9c') {
  let out = '';
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      // A fixed hash, so the same block always lights the same windows.
      const on = ((c * 7 + r * 13 + x) % 5) > 1;
      out += `<rect x="${x + c * gap}" y="${y + r * gap}" width="30" height="34" rx="5"
               fill="${on ? lit : dim}" ${sw(4)}/>`;
    }
  }
  return out;
}

/** A skyline band of plain blocks, for depth behind the real buildings. */
function skyline(y, fill, seed = 3) {
  let d = `M -140 ${y + 520}`;
  let x = -140;
  let h = 0;
  while (x < 1220) {
    const w = 80 + ((x * seed) % 5) * 26;
    h = 120 + ((x * (seed + 2)) % 7) * 44;
    d += ` L ${x} ${y + 520 - h} L ${x + w} ${y + 520 - h}`;
    x += w;
  }
  d += ` L ${x} ${y + 520} Z`;
  return `<path d="${d}" fill="${fill}"/>`;
}

function streetLamp(x, y, post = '#2a2340', glow = '#ffe9a8') {
  return `<g>
    <rect x="${x - 9}" y="${y - 520}" width="18" height="520" rx="9" fill="${post}" ${sw(6)}/>
    <path d="M ${x - 4} ${y - 520} q 0 -52 56 -52" fill="none" stroke="${OUT}" stroke-width="16"/>
    <ellipse cx="${x + 54}" cy="${y - 560}" rx="30" ry="20" fill="${glow}" ${sw(6)}/>
    <ellipse cx="${x + 54}" cy="${y - 556}" rx="96" ry="70" fill="${glow}" opacity=".16"/>
  </g>`;
}

/** Bulbs on a slack cable, the single cheapest way to make a shot feel warm. */
function stringLights(x1, y1, x2, y2, n = 14, sag = 130) {
  let out = `<path d="M ${x1} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag} ${x2} ${y2}"
               fill="none" stroke="${OUT}" stroke-width="6"/>`;
  const cols = ['#ffd36e', '#8fe3d0', '#ff9ec4', '#bba4ff'];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const mx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
    const my = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * ((y1 + y2) / 2 + sag) + t * t * y2;
    out += `<circle cx="${mx}" cy="${my + 18}" r="11" fill="${cols[i % 4]}" ${sw(4)}/>`;
  }
  return out;
}

// ---------------------------------------------------------------------------

export const SCENES = {

  /** Snowy street at night. The opening location in the reference format. */
  streetSnow: () => `
    <rect x="-140" y="-200" width="1360" height="2320" fill="#101a38"/>
    <circle cx="880" cy="250" r="96" fill="#eef1ff"/>
    <circle cx="880" cy="250" r="170" fill="#eef1ff" opacity=".12"/>
    ${[...Array(34)].map((_, i) =>
      `<circle cx="${(i * 197) % 1340 - 130}" cy="${(i * 313) % 900}" r="${2 + (i % 3)}" fill="#fff" opacity=".7"/>`).join('')}
    ${skyline(560, '#16224a', 3)}
    <g>
      <rect x="-120" y="700" width="520" height="900" rx="14" fill="#2f4d8f" ${sw(8)}/>
      ${windows(-60, 770, 6, 5, 76, '#bcd8ff', '#24407a')}
      <rect x="430" y="820" width="430" height="780" rx="14" fill="#3a5ca6" ${sw(8)}/>
      ${windows(480, 890, 5, 4, 76, '#d6e8ff', '#2b4a8c')}
      <rect x="890" y="760" width="420" height="840" rx="14" fill="#2b4884" ${sw(8)}/>
      ${windows(940, 830, 5, 5, 76, '#bcd8ff', '#223a70')}
    </g>
    <path d="M -140 1560 h 1360 v 560 h -1360 z" fill="#e8f0ff" ${sw(8)}/>
    <path d="M -140 1560 q 200 -46 420 -6 q 230 42 470 -10 q 240 -52 470 8 v 40 h -1360 z"
          fill="#fbfdff" stroke="none"/>
    ${streetLamp(1010, 1600)}`,

  /** The same street at dusk: pink sky, warm windows, petals instead of snow. */
  streetDusk: () => `
    <defs><linearGradient id="skDusk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b1f63"/><stop offset=".52" stop-color="#9c4a8c"/>
      <stop offset="1" stop-color="#f4a071"/></linearGradient></defs>
    <rect x="-140" y="-200" width="1360" height="2320" fill="url(#skDusk)"/>
    <circle cx="300" cy="330" r="86" fill="#ffe9b8" opacity=".9"/>
    ${skyline(600, '#6b3a7e', 4)}
    <g>
      <rect x="-130" y="740" width="470" height="880" rx="14" fill="#5b3580" ${sw(8)}/>
      ${windows(-70, 810, 5, 5, 78)}
      <rect x="370" y="690" width="400" height="930" rx="14" fill="#6e4091" ${sw(8)}/>
      ${windows(420, 760, 4, 6, 78)}
      <rect x="800" y="790" width="430" height="830" rx="14" fill="#53307a" ${sw(8)}/>
      ${windows(850, 860, 5, 4, 78)}
    </g>
    <rect x="-140" y="1600" width="1360" height="520" fill="#5d3a7a" ${sw(8)}/>
    <path d="M -140 1660 h 1360" stroke="#7b529a" stroke-width="10" fill="none"/>
    ${streetLamp(960, 1640, '#34234d')}`,

  /** Living room. Interior breaks up a run of street shots. */
  room: () => `
    <rect x="-140" y="-200" width="1360" height="2320" fill="#f3dcc4"/>
    ${[...Array(28)].map((_, i) =>
      `<rect x="${-140 + i * 50}" y="-200" width="3" height="1900" fill="#e4c9ad" opacity=".55"/>`).join('')}
    <rect x="-140" y="1560" width="1360" height="560" fill="#b5703f" ${sw(8)}/>
    ${[...Array(10)].map((_, i) =>
      `<rect x="${-140 + i * 140}" y="1560" width="5" height="560" fill="#9a5c31"/>`).join('')}
    <ellipse cx="540" cy="1810" rx="520" ry="150" fill="#f0a07c" ${sw(8)}/>
    <ellipse cx="540" cy="1810" rx="400" ry="108" fill="none" stroke="#f7bfa1" stroke-width="12"/>
    <g>
      <rect x="560" y="420" width="470" height="620" rx="16" fill="#3b2a63" ${sw(9)}/>
      <rect x="560" y="420" width="470" height="620" rx="16" fill="none" ${sw(9)}/>
      <path d="M 795 420 v 620 M 560 730 h 470" stroke="${OUT}" stroke-width="12"/>
      <circle cx="930" cy="560" r="54" fill="#ffeec2"/>
      <rect x="520" y="390" width="70" height="700" rx="16" fill="#ef7d72" ${sw(8)}/>
      <rect x="1000" y="390" width="70" height="700" rx="16" fill="#ef7d72" ${sw(8)}/>
      <rect x="500" y="370" width="590" height="40" rx="12" fill="#b5703f" ${sw(8)}/>
    </g>
    <g>
      <rect x="-160" y="1180" width="900" height="390" rx="34" fill="#3fb9a4" ${sw(9)}/>
      <rect x="-90" y="1250" width="260" height="190" rx="24" fill="#f5cf55" ${sw(8)}/>
      <rect x="210" y="1250" width="260" height="190" rx="24" fill="#f5cf55" opacity="0" ${sw(8)}/>
    </g>
    <g>
      <rect x="40" y="300" width="330" height="26" rx="10" fill="#b5703f" ${sw(8)}/>
      <rect x="150" y="190" width="90" height="110" rx="16" fill="#8b5bbf" ${sw(8)}/>
      <circle cx="195" cy="170" r="66" fill="#2f9e6e" ${sw(8)}/>
    </g>`,

  /** Rooftop at sunset, string lights, city below. The "payoff" location. */
  rooftop: () => `
    <defs><linearGradient id="skRoof" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5a2a76"/><stop offset=".5" stop-color="#b8548f"/>
      <stop offset="1" stop-color="#f7b173"/></linearGradient>
      <radialGradient id="sunRoof" cx=".5" cy="1" r="1">
      <stop offset="0" stop-color="#ffd9a0" stop-opacity=".95"/>
      <stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient></defs>
    <rect x="-140" y="-200" width="1360" height="2320" fill="url(#skRoof)"/>
    <rect x="-140" y="400" width="1360" height="1100" fill="url(#sunRoof)"/>
    ${[...Array(9)].map((_, i) =>
      `<path d="M 540 1180 L ${-200 + i * 230} 180 L ${-120 + i * 230} 180 Z"
             fill="#ffd9a0" opacity=".10"/>`).join('')}
    <g>
      <ellipse cx="240" cy="430" rx="130" ry="56" fill="#f49ab0" ${sw(7)}/>
      <ellipse cx="930" cy="330" rx="104" ry="46" fill="#f49ab0" ${sw(7)}/>
    </g>
    ${skyline(800, '#7b3d84', 5)}
    <g>
      <rect x="-140" y="1100" width="400" height="460" fill="#5f2f70" ${sw(8)}/>
      ${windows(-80, 1160, 4, 4, 80, '#ffd36e', '#4a2258')}
      <rect x="300" y="1180" width="360" height="380" fill="#552a66" ${sw(8)}/>
      ${windows(350, 1240, 4, 3, 80, '#ffd36e', '#41204e')}
      <rect x="700" y="1120" width="520" height="440" fill="#5f2f70" ${sw(8)}/>
      ${windows(760, 1180, 5, 4, 80, '#ffd36e', '#4a2258')}
    </g>
    <rect x="-140" y="1540" width="1360" height="580" fill="#d98f63" ${sw(8)}/>
    <rect x="-140" y="1540" width="1360" height="34" fill="#c47b51"/>
    ${[...Array(24)].map((_, i) =>
      `<circle cx="${-100 + i * 58}" cy="${1640 + (i % 3) * 90}" r="4" fill="#c47b51" opacity=".7"/>`).join('')}
    <g>
      <rect x="120" y="1330" width="700" height="34" rx="12" fill="#a8683f" ${sw(8)}/>
      <rect x="120" y="1380" width="700" height="34" rx="12" fill="#a8683f" ${sw(8)}/>
      <rect x="150" y="1364" width="30" height="190" fill="#8d5531" ${sw(7)}/>
      <rect x="760" y="1364" width="30" height="190" fill="#8d5531" ${sw(7)}/>
    </g>
    <rect x="-20" y="560" width="20" height="820" fill="#7a4a2c" ${sw(7)}/>
    <rect x="1080" y="520" width="20" height="860" fill="#7a4a2c" ${sw(7)}/>
    ${stringLights(-10, 600, 1090, 560, 15, 150)}`,

  /** Hotel corridor with a door, for the "behind closed doors" beat. */
  corridor: () => `
    <rect x="-140" y="-200" width="1360" height="2320" fill="#8c5fae"/>
    <rect x="-140" y="-200" width="1360" height="1180" fill="#9c6cbd"/>
    <rect x="-140" y="980" width="1360" height="34" fill="#6d458c"/>
    <rect x="-140" y="1014" width="1360" height="1106" fill="#6d458c"/>
    ${[...Array(16)].map((_, i) =>
      `<rect x="${-140 + i * 88}" y="1014" width="6" height="1106" fill="#5c3878" opacity=".6"/>`).join('')}
    <g>
      <rect x="330" y="300" width="470" height="1260" rx="14" fill="#f6eefb" ${sw(10)}/>
      <rect x="386" y="370" width="358" height="520" rx="10" fill="#f2b6d4" ${sw(8)}/>
      <rect x="386" y="940" width="358" height="540" rx="10" fill="#f2b6d4" ${sw(8)}/>
      <circle cx="756" cy="940" r="24" fill="#e8b84b" ${sw(7)}/>
      <g transform="rotate(-8 700 700)">
        <path d="M 700 700 v 90" stroke="${OUT}" stroke-width="7"/>
        <rect x="614" y="790" width="176" height="104" rx="18" fill="#ef6ca8" ${sw(8)}/>
      </g>
    </g>
    <g>
      <rect x="-60" y="520" width="300" height="240" rx="14" fill="#f5cf55" ${sw(8)}/>
      <path d="M -10 700 l 80 -90 l 60 60 l 70 -80 v 110 z" fill="#ef6ca8" ${sw(7)}/>
    </g>
    <rect x="900" y="560" width="200" height="30" rx="12" fill="#f5cf55" ${sw(8)}/>`,
};

/**
 * Wrap a scene body in the SVG the stage expects.
 *
 * `uid` suffixes every gradient id. Without it, using one scene in two shots
 * puts two elements with the same id in one document, and the second one's
 * sky rendered black - a rooftop sunset came out as a night sky purely
 * because the shot list used that location twice.
 */
export function scene(name, uid = '') {
  const body = SCENES[name];
  if (!body) throw new Error(`unknown scene "${name}" (have: ${Object.keys(SCENES).join(', ')})`);
  let svg = body();
  if (uid) {
    svg = svg.replace(/id="([A-Za-z][\w-]*)"/g, (_, id) => `id="${id}_${uid}"`)
             .replace(/url\(#([A-Za-z][\w-]*)\)/g, (_, id) => `url(#${id}_${uid})`);
  }
  return `<svg class="bg" viewBox="-140 -200 1360 2320" preserveAspectRatio="xMidYMid slice"
            xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
}

export const SCENE_NAMES = Object.keys(SCENES);
