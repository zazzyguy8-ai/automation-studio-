/**
 * A flat-vector character, drawn as SVG and rigged so it can be posed.
 *
 * This exists because the reference format that actually works on TikTok is
 * not narration over slides - it is two consistent cartoon characters acting
 * out a song. The consistency is the whole trick: the same face in every shot
 * is what stops it reading as AI. A generator gives that for free, because the
 * same options always produce the same character.
 *
 * The look is deliberately in the flat-outline family - thick dark outline,
 * flat fills, oversized head, large eyes. It is its own character, not a copy
 * of anyone's avatar library.
 *
 * The rig is two bones per arm (shoulder, elbow) plus a head pivot and a body
 * bob. Poses are angles, so a pose is data and can be interpolated between
 * frames. Everything animatable carries a data-rig name; nothing here uses CSS
 * transitions, because the renderer must be able to paint any t in any order
 * and get identical pixels.
 */

const OUT = '#1b1220';        // the outline colour, used everywhere
const SW = 9;                 // outline weight at this viewBox scale

export const SKIN = {
  porcelain: { base: '#f6d3bb', shade: '#e0b398' },
  sand:      { base: '#eab98c', shade: '#d39e6e' },
  honey:     { base: '#d79a63', shade: '#bc7f4a' },
  bronze:    { base: '#a96a3f', shade: '#8d552f' },
  umber:     { base: '#7a4526', shade: '#61341b' },
  espresso:  { base: '#4e2a17', shade: '#3a1d0e' },
};

export const HAIR = {
  black:    '#1d1622',
  espresso: '#3a2318',
  chestnut: '#5a3320',
  auburn:   '#7d3a1d',
  honey:    '#b4742f',
  blonde:   '#dcab4f',
  platinum: '#e8dcc8',
  violet:   '#6b3f8f',
  rose:     '#c2537e',
};

/**
 * Named arm poses, in degrees.
 *
 * SVG rotates clockwise, so the same gesture needs opposite signs on the two
 * arms. Rather than leave that as a trap, the convention is fixed here and was
 * checked by rendering every pose: on the LEFT arm a positive shoulder angle
 * lifts it away from the body and a positive elbow angle folds the forearm in
 * across the chest; on the RIGHT arm both are negative. Reading a row tells
 * you the gesture.
 */
export const POSES = {
  stand:     { lShoulder:  7, lElbow:   -4, rShoulder:   -7, rElbow:  4 },
  relaxed:   { lShoulder: 13, lElbow:  -10, rShoulder:  -13, rElbow: 10 },
  clasp:     { lShoulder: 16, lElbow:  -84, rShoulder:  -16, rElbow: 84 },
  pocket:    { lShoulder: 12, lElbow:  -46, rShoulder:  -12, rElbow: 46 },
  // One arm out along the shoulders of whoever is standing on that side.
  armAround: { lShoulder: 94, lElbow:  -26, rShoulder:   -7, rElbow:  4 },
  heldClose: { lShoulder:  7, lElbow:   -4, rShoulder:  -94, rElbow: 26 },
  reachOut:  { lShoulder: 58, lElbow:  -34, rShoulder:  -58, rElbow: 34 },
  handsUp:   { lShoulder:152, lElbow:  -22, rShoulder: -152, rElbow: 22 },
  point:     { lShoulder:  8, lElbow:   -5, rShoulder:  -78, rElbow:  6 },
  hug:       { lShoulder: 44, lElbow:  -72, rShoulder:  -44, rElbow: 72 },
  shrug:     { lShoulder: 34, lElbow:  -68, rShoulder:  -34, rElbow: 68 },
};

/** Named faces. Each is a flag set the markup reads; no geometry lives here. */
export const FACES = {
  neutral: { eyes: 'open',   mouth: 'soft',   brow:  0 },
  smile:   { eyes: 'open',   mouth: 'smile',  brow: -2 },
  beam:    { eyes: 'happy',  mouth: 'grin',   brow: -4 },
  laugh:   { eyes: 'happy',  mouth: 'open',   brow: -4 },
  soft:    { eyes: 'half',   mouth: 'smile',  brow: -3 },
  shock:   { eyes: 'wide',   mouth: 'o',      brow: -9 },
  sad:     { eyes: 'open',   mouth: 'frown',  brow:  8 },
  wink:    { eyes: 'wink',   mouth: 'grin',   brow: -3 },
};

// ---------------------------------------------------------------------------
// Face parts. Split out so an expression is a lookup rather than a branch
// tangled into one long template.
// ---------------------------------------------------------------------------

function eye(cx, cy, kind, flip = 1) {
  const o = `stroke="${OUT}" stroke-width="${SW * 0.78}" stroke-linecap="round"`;
  switch (kind) {
    case 'happy':   // upward arc, the closed-in-delight eye
      return `<path d="M ${cx - 27} ${cy + 7} q 27 -32 54 0" fill="none" ${o}/>`;
    case 'half':
      return `<g>
        <ellipse cx="${cx}" cy="${cy}" rx="26" ry="20" fill="#fff" stroke="${OUT}" stroke-width="${SW * 0.7}"/>
        <circle cx="${cx}" cy="${cy + 4}" r="13" fill="#23171f"/>
        <circle cx="${cx + 5}" cy="${cy - 1}" r="4.5" fill="#fff"/>
        <path d="M ${cx - 27} ${cy - 6} q 27 -12 54 0" fill="none" ${o}/>
      </g>`;
    case 'wide':
      return `<g>
        <ellipse cx="${cx}" cy="${cy}" rx="29" ry="31" fill="#fff" stroke="${OUT}" stroke-width="${SW * 0.7}"/>
        <circle cx="${cx}" cy="${cy + 2}" r="13" fill="#23171f"/>
        <circle cx="${cx + 5}" cy="${cy - 4}" r="5" fill="#fff"/>
      </g>`;
    case 'wink':
      return flip > 0
        ? `<path d="M ${cx - 25} ${cy + 6} q 25 -30 50 0" fill="none" ${o}/>`
        : eye(cx, cy, 'open');
    default:        // open
      return `<g>
        <ellipse cx="${cx}" cy="${cy}" rx="27" ry="27" fill="#fff" stroke="${OUT}" stroke-width="${SW * 0.7}"/>
        <circle cx="${cx}" cy="${cy + 2}" r="13.5" fill="#23171f"/>
        <circle cx="${cx + 5}" cy="${cy - 4}" r="5" fill="#fff"/>
        <circle cx="${cx - 6}" cy="${cy + 8}" r="2.4" fill="#fff" opacity=".7"/>
      </g>`;
  }
}

function mouth(cx, cy, kind) {
  const o = `stroke="${OUT}" stroke-width="${SW * 0.8}" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case 'grin':
      return `<g>
        <path d="M ${cx - 34} ${cy - 4} q 34 42 68 0 q -34 14 -68 0 z" fill="#3a1420" ${o}/>
        <path d="M ${cx - 28} ${cy - 2} q 28 9 56 0 z" fill="#fff" stroke="none"/>
      </g>`;
    case 'open':
      return `<g>
        <ellipse cx="${cx}" cy="${cy + 8}" rx="28" ry="30" fill="#3a1420" ${o}/>
        <path d="M ${cx - 24} ${cy - 11} q 24 10 48 0 z" fill="#fff" stroke="none"/>
        <ellipse cx="${cx}" cy="${cy + 26}" rx="15" ry="11" fill="#d4566d" stroke="none"/>
      </g>`;
    case 'o':
      return `<ellipse cx="${cx}" cy="${cy + 6}" rx="17" ry="22" fill="#3a1420" ${o}/>`;
    case 'frown':
      return `<path d="M ${cx - 25} ${cy + 12} q 25 -24 50 0" fill="none" ${o}/>`;
    case 'smile':
      return `<path d="M ${cx - 27} ${cy - 2} q 27 28 54 0" fill="none" ${o}/>`;
    default:        // soft
      return `<path d="M ${cx - 18} ${cy + 2} q 18 12 36 0" fill="none" ${o}/>`;
  }
}

function brows(cy, lift) {
  const o = `stroke="${OUT}" stroke-width="${SW * 0.72}" stroke-linecap="round" fill="none"`;
  return `<g data-rig="brows" transform="translate(0 ${lift})">
    <path d="M -96 ${cy} q 26 -15 52 -2" ${o}/>
    <path d="M  44 ${cy - 2} q 26 -13 52 2" ${o}/>
  </g>`;
}

// ---------------------------------------------------------------------------
// Hair. Drawn in two pieces - a mass behind the head and a fringe in front -
// because that is what makes a flat character read as having volume.
// ---------------------------------------------------------------------------

function hairBack(style, col) {
  switch (style) {
    case 'long':
      return `<path d="M -118 -46 q -16 150 -6 252 q 30 16 56 18 q -26 -130 -18 -264 z
                       M 118 -46 q 16 150 6 252 q -30 16 -56 18 q 26 -130 18 -264 z"
              fill="${col}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>`;
    case 'bob':
      return `<path d="M -120 -40 q -12 92 2 146 q 34 14 58 14 l -14 -160 z
                       M 120 -40 q 12 92 -2 146 q -34 14 -58 14 l 14 -160 z"
              fill="${col}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>`;
    case 'bun':
      return `<circle cx="0" cy="-138" r="46" fill="${col}" stroke="${OUT}" stroke-width="${SW}"/>`;
    default:
      return '';
  }
}

function hairFront(style, col) {
  const s = `fill="${col}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"`;
  switch (style) {
    case 'long':
    case 'bob':
      return `<path d="M -130 -10 q 0 -142 130 -142 q 130 0 130 142
                       q -18 -62 -72 -76 q -26 40 -86 30 q -56 -10 -70 46 z" ${s}/>`;
    case 'bun':
      return `<path d="M -116 -30 q 10 -98 116 -98 q 106 0 116 98 q -40 -52 -116 -52 q -76 0 -116 52 z" ${s}/>`;
    case 'fade':
      return `<path d="M -112 -26 q 8 -92 112 -92 q 104 0 112 92 q -44 -34 -112 -34 q -68 0 -112 34 z" ${s}/>`;
    case 'curls':
      return `<g ${s}><circle cx="-86" cy="-60" r="40"/><circle cx="-30" cy="-92" r="44"/>
              <circle cx="30" cy="-92" r="44"/><circle cx="86" cy="-60" r="40"/>
              <circle cx="0" cy="-66" r="46"/></g>`;
    default:
      return '';
  }
}

function hat(style, col, col2) {
  const s = `stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"`;
  switch (style) {
    case 'bucket':
      return `<g data-rig="hat">
        <path d="M -106 -74 q 6 -64 106 -64 q 100 0 106 64 z" fill="${col}" ${s}/>
        <path d="M -142 -74 q 142 36 284 0 q -18 52 -142 52 q -124 0 -142 -52 z"
              fill="${col2}" ${s}/>
      </g>`;
    case 'cap':
      return `<g data-rig="hat">
        <path d="M -100 -56 q 4 -88 100 -88 q 96 0 100 88 z" fill="${col}" ${s}/>
        <path d="M 96 -56 q 72 4 78 34 q -78 10 -78 -34 z" fill="${col2}" ${s}/>
      </g>`;
    case 'beanie':
      return `<g data-rig="hat">
        <path d="M -102 -50 q 2 -96 102 -96 q 100 0 102 96 z" fill="${col}" ${s}/>
        <rect x="-112" y="-60" width="224" height="34" rx="17" fill="${col2}" ${s}/>
      </g>`;
    default:
      return '';
  }
}

function glasses(style) {
  if (!style || style === 'none') return '';
  const s = `fill="none" stroke="${OUT}" stroke-width="${SW * 0.85}"`;
  if (style === 'round') {
    return `<g data-rig="glasses">
      <circle cx="-62" cy="14" r="46" fill="#dff0ff" opacity=".13"/>
      <circle cx="62" cy="14" r="46" fill="#dff0ff" opacity=".13"/>
      <path d="M -88 -8 l 26 -14 l 12 8 l -26 14 z" fill="#fff" opacity=".42"/>
      <path d="M 36 -8 l 26 -14 l 12 8 l -26 14 z" fill="#fff" opacity=".42"/>
      <circle cx="-62" cy="14" r="46" ${s}/><circle cx="62" cy="14" r="46" ${s}/>
      <path d="M -16 12 h 32" ${s}/></g>`;
  }
  return `<g data-rig="glasses">
    <rect x="-112" y="-16" width="96" height="60" rx="16" fill="#dff0ff" opacity=".13"/>
    <rect x="16" y="-16" width="96" height="60" rx="16" fill="#dff0ff" opacity=".13"/>
    <path d="M -106 34 l 34 -44 l 16 0 l -34 44 z" fill="#fff" opacity=".40"/>
    <path d="M 22 34 l 34 -44 l 16 0 l -34 44 z" fill="#fff" opacity=".40"/>
    <rect x="-112" y="-16" width="96" height="60" rx="16" ${s}/>
    <rect x="16" y="-16" width="96" height="60" rx="16" ${s}/>
    <path d="M -16 12 h 32" ${s}/></g>`;
}

// ---------------------------------------------------------------------------
// Arms. Two bones, so a pose is four numbers and the renderer can ease between
// two poses without knowing anything about anatomy.
// ---------------------------------------------------------------------------

function arm(side, sleeve, skin, ang = { s: 0, e: 0 }) {
  const k = side === 'l' ? -1 : 1;
  const sx = k * 108;                       // shoulder x
  const sy = 352;                          // shoulder y
  const s = `stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;
  return `<g data-rig="${side}Shoulder" transform="rotate(${ang.s} ${sx} ${sy})">
    <rect x="${sx - 31}" y="${sy - 18}" width="62" height="134" rx="31" fill="${sleeve}" ${s}/>
    <g data-rig="${side}Elbow" transform="rotate(${ang.e} ${sx} ${sy + 100})">
      <rect x="${sx - 28}" y="${sy + 86}" width="56" height="124" rx="28" fill="${sleeve}" ${s}/>
      <circle cx="${sx}" cy="${sy + 218}" r="34" fill="${skin.base}" ${s}/>
    </g>
  </g>`;
}

// ---------------------------------------------------------------------------

/**
 * Build one character.
 *
 * The returned SVG has no width or height, only a viewBox, so the caller
 * scales it with CSS and a character can be any size in any shot.
 */
export function avatar(opts = {}) {
  const {
    id = 'ch',
    skin: skinName = 'sand',
    hair: hairStyle = 'long',
    hairColor = HAIR.espresso,
    hat: hatStyle = 'none',
    hatColor = '#6b4fa8',
    hatColor2 = '#5a3f92',
    glasses: glassesStyle = 'none',
    jacket = '#6b4fa8',
    jacketShade = '#5a3f92',
    top = '#f3f1f6',
    trousers = '#5b4aa0',
    shoes = '#f3f1f6',
    shoeSole = '#2b2433',
    earrings = false,
    face = 'smile',
    pose = 'stand',
  } = opts;

  const skin = SKIN[skinName] ?? SKIN.sand;
  const f = FACES[face] ?? FACES.smile;
  const p = POSES[pose] ?? POSES.stand;
  const s = `stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;

  return `
<svg id="${id}" class="av" viewBox="-350 -300 700 1180" xmlns="http://www.w3.org/2000/svg"
     data-pose='${JSON.stringify(p)}'>
  <g data-rig="body" transform="translate(0 0)">

    <!-- legs -->
    <path d="M -78 560 q -10 150 -4 230 h 68 q 4 -120 10 -230 z" fill="${trousers}" ${s}/>
    <path d="M  78 560 q 10 150 4 230 h -68 q -4 -120 -10 -230 z" fill="${trousers}" ${s}/>
    <path d="M -50 640 q 4 80 2 130" fill="none" stroke="${OUT}" stroke-width="${SW * 0.4}" opacity=".45"/>
    <path d="M  50 640 q -4 80 -2 130" fill="none" stroke="${OUT}" stroke-width="${SW * 0.4}" opacity=".45"/>

    <!-- shoes -->
    <path d="M -82 784 q -6 44 2 56 h 74 q 6 -30 2 -56 z" fill="${shoes}" ${s}/>
    <path d="M  82 784 q 6 44 -2 56 h -74 q -6 -30 -2 -56 z" fill="${shoes}" ${s}/>
    <rect x="-86" y="826" width="82" height="22" rx="11" fill="${shoeSole}" ${s}/>
    <rect x="4"  y="826" width="82" height="22" rx="11" fill="${shoeSole}" ${s}/>

    <!-- torso: the top, then the open jacket over it -->
    <path d="M -104 318 q 104 -26 208 0 q 14 140 8 252 q -112 26 -224 0 q -6 -112 8 -252 z"
          fill="${top}" ${s}/>
    <path d="M -104 318 q -22 148 -14 256 q 42 12 72 14 q -10 -140 -6 -272 z"
          fill="${jacket}" ${s}/>
    <path d="M  104 318 q 22 148 14 256 q -42 12 -72 14 q 10 -140 6 -272 z"
          fill="${jacket}" ${s}/>
    <path d="M -96 392 q 40 8 78 8 M -92 462 q 40 8 78 8 M -88 532 q 40 8 78 8"
          fill="none" stroke="${OUT}" stroke-width="${SW * 0.38}" opacity=".4"/>
    <path d="M 96 392 q -40 8 -78 8 M 92 462 q -40 8 -78 8 M 88 532 q -40 8 -78 8"
          fill="none" stroke="${OUT}" stroke-width="${SW * 0.38}" opacity=".4"/>

    <!-- neck, then a collar so it meets the jacket instead of floating on it -->
    <rect x="-36" y="228" width="72" height="104" rx="30" fill="${skin.shade}" ${s}/>
    <path d="M -96 330 q 46 -24 96 -24 q 50 0 96 24 q -44 30 -96 30 q -52 0 -96 -30 z"
          fill="${jacketShade}" ${s}/>

    <!-- head -->
    <g data-rig="head" transform="rotate(0 0 200)">
      <g transform="translate(0 86)">
        ${hairBack(hairStyle, hairColor)}
        <ellipse cx="-126" cy="30" rx="22" ry="30" fill="${skin.base}" ${s}/>
        <ellipse cx="126"  cy="30" rx="22" ry="30" fill="${skin.base}" ${s}/>
        ${earrings ? `<circle cx="-128" cy="56" r="13" fill="none" stroke="#e8b84b" stroke-width="7"/>
                      <circle cx="128"  cy="56" r="13" fill="none" stroke="#e8b84b" stroke-width="7"/>` : ''}
        <path d="M -122 -18 q 0 -124 122 -124 q 122 0 122 124 q 0 96 -30 134
                 q -34 42 -92 42 q -58 0 -92 -42 q -30 -38 -30 -134 z"
              fill="${skin.base}" ${s}/>
        ${hairFront(hairStyle, hairColor)}
        ${brows(-34, f.brow)}
        <g data-rig="eyes">
          ${eye(-62, 14, f.eyes, 1)}
          ${eye(62, 14, f.eyes, -1)}
        </g>
        ${glassesStyle !== 'none' ? glasses(glassesStyle) : ''}
        <path d="M 0 42 q 10 16 -4 22" fill="none" stroke="${OUT}"
              stroke-width="${SW * 0.6}" stroke-linecap="round" opacity=".65"/>
        <ellipse cx="-86" cy="70" rx="26" ry="17" fill="#ff7e9d" opacity=".28"/>
        <ellipse cx="86"  cy="70" rx="26" ry="17" fill="#ff7e9d" opacity=".28"/>
        ${mouth(0, 92, f.mouth)}
        ${hatStyle !== 'none' ? hat(hatStyle, hatColor, hatColor2) : ''}
      </g>
    </g>

    <!-- both arms in front: a raised far arm disappeared behind the torso -->
    ${arm('l', jacketShade, skin, { s: p.lShoulder, e: p.lElbow })}
    ${arm('r', jacket, skin, { s: p.rShoulder, e: p.rElbow })}
  </g>
</svg>`.trim();
}

/**
 * The runtime that poses a character in the browser.
 *
 * Injected into the page as a string rather than imported, because the page is
 * a standalone document screenshotted by Playwright and has no module loader.
 * Every value is derived from t, so any frame can be painted at any time and
 * come out identical - which is the contract the whole renderer rests on.
 */
export const AVATAR_RUNTIME = `
function avSet(root, name, deg, cx, cy) {
  const n = root.querySelector('[data-rig="' + name + '"]');
  if (n) n.setAttribute('transform', 'rotate(' + deg.toFixed(2) + ' ' + cx + ' ' + cy + ')');
}
function avLerp(a, b, k) { return a + (b - a) * k; }

/**
 * Pose one character for time t.
 *   spec.pose      target pose angles (already resolved to numbers)
 *   spec.from      optional pose to ease out of
 *   spec.blend     0..1 through that ease
 *   spec.bob       vertical breathing amplitude in viewBox units
 *   spec.beat      beats per second, drives the bob and a small head tilt
 */
function avPose(root, t, spec) {
  const p = spec.pose, q = spec.from || spec.pose, k = spec.blend == null ? 1 : spec.blend;
  const ls = avLerp(q.lShoulder, p.lShoulder, k);
  const le = avLerp(q.lElbow,    p.lElbow,    k);
  const rs = avLerp(q.rShoulder, p.rShoulder, k);
  const re = avLerp(q.rElbow,    p.rElbow,    k);

  // A slow sway on top of the pose, so a held pose is never a frozen image.
  const w = Math.sin(t * 2 * Math.PI * (spec.beat || 0.5));
  const w2 = Math.sin(t * 2 * Math.PI * (spec.beat || 0.5) * 0.5 + 1.1);

  avSet(root, 'lShoulder', ls + w * 2.2, -108, 352);
  avSet(root, 'lElbow',    le + w * 1.6, -108, 452);
  avSet(root, 'rShoulder', rs - w * 2.2,  108, 352);
  avSet(root, 'rElbow',    re - w * 1.6,  108, 452);
  avSet(root, 'head',      w2 * 1.8, 0, 200);

  const body = root.querySelector('[data-rig="body"]');
  if (body) {
    const bob = (spec.bob == null ? 7 : spec.bob) * Math.sin(t * 2 * Math.PI * (spec.beat || 0.5) * 2);
    body.setAttribute('transform', 'translate(0 ' + bob.toFixed(2) + ')');
  }
}
`;
