/**
 * Props: the objects a shot is ABOUT.
 *
 * The first cut of this pipeline produced ten shots of two characters standing
 * side by side facing front, and it was dull for exactly that reason. The
 * reference format it copies does not work because of its characters - it
 * works because a giant heart fills the frame on the word "heart", a door
 * closes on the word behind, a knife appears on the word knife. The prop IS
 * the visual idea; the characters are there to react to it.
 *
 * Each prop is flat vector on a 200x200 box so the caller can place and scale
 * it without knowing what it looks like. Nothing animates in here: the
 * renderer drives entrance, float and exit from t, same determinism contract
 * as everything else.
 */

const OUT = '#1b1220';
const s = (w = 9) => `stroke="${OUT}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

export const PROPS = {

  heart: (c = '#ff4d7e') => `
    <path d="M 100 178 C 30 126 14 92 14 64 C 14 34 38 16 62 16
             C 80 16 94 26 100 40 C 106 26 120 16 138 16
             C 162 16 186 34 186 64 C 186 92 170 126 100 178 Z"
          fill="${c}" ${s(10)}/>
    <path d="M 52 54 q 12 -18 30 -18" fill="none" stroke="#fff" stroke-width="11"
          stroke-linecap="round" opacity=".55"/>`,

  /** A heart with a split down it, for the line where someone is frozen. */
  frozenHeart: () => `
    <path d="M 100 178 C 30 126 14 92 14 64 C 14 34 38 16 62 16
             C 80 16 94 26 100 40 C 106 26 120 16 138 16
             C 162 16 186 34 186 64 C 186 92 170 126 100 178 Z"
          fill="#7fd3f2" ${s(10)}/>
    <path d="M 100 34 l -16 38 l 22 16 l -18 36 l 14 20 l -8 -42 l -20 -14 l 26 -54 z"
          fill="#e8f7ff" stroke="${OUT}" stroke-width="7" stroke-linejoin="round"/>
    <path d="M 44 24 l 10 22 l 22 10 l -22 10 l -10 22 l -10 -22 l -22 -10 l 22 -10 z"
          fill="#e8f7ff" stroke="${OUT}" stroke-width="6"/>`,

  /** Sun, for the opening line. */
  sun: () => `
    <g stroke="${OUT}" stroke-width="9" stroke-linecap="round">
      ${[...Array(12)].map((_, i) => {
        const a = (i * 30) * Math.PI / 180;
        return `<line x1="${100 + Math.cos(a) * 74}" y1="${100 + Math.sin(a) * 74}"
                      x2="${100 + Math.cos(a) * 96}" y2="${100 + Math.sin(a) * 96}"
                      stroke="#ffc955"/>`;
      }).join('')}
    </g>
    <circle cx="100" cy="100" r="62" fill="#ffd978" ${s(10)}/>
    <circle cx="78" cy="80" r="14" fill="#fff" opacity=".5"/>`,

  /** Steaming cup, for warming up. */
  cup: () => `
    <path d="M 52 90 h 96 v 56 q 0 30 -48 30 q -48 0 -48 -30 z" fill="#f3f1f6" ${s(9)}/>
    <path d="M 148 104 q 30 0 30 22 q 0 22 -30 22" fill="none" ${s(9)}/>
    <path d="M 52 90 h 96 v 16 h -96 z" fill="#b5703f" stroke="none"/>
    <g fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".85">
      <path d="M 78 68 q 12 -14 0 -28 q -12 -14 0 -26"/>
      <path d="M 106 62 q 12 -14 0 -28 q -12 -14 0 -26"/>
      <path d="M 132 70 q 12 -14 0 -28"/>
    </g>`,

  /** Knife. Appears on the word, which is the whole point of having it. */
  knife: () => `
    <path d="M 36 150 l 96 -112 q 16 -18 24 -6 q 8 12 -6 30 l -88 106 z"
          fill="#dfe6f2" ${s(9)}/>
    <path d="M 36 150 l -18 22 q -8 10 2 18 q 10 8 18 -2 l 20 -20 z"
          fill="#5b4aa0" ${s(9)}/>
    <path d="M 64 124 l 72 -86" fill="none" stroke="#fff" stroke-width="6" opacity=".7"/>`,

  /** Delivery box. */
  box: () => `
    <path d="M 24 76 l 76 -34 l 76 34 l -76 34 z" fill="#d3a06a" ${s(9)}/>
    <path d="M 24 76 v 72 l 76 34 v -72 z" fill="#b5834f" ${s(9)}/>
    <path d="M 176 76 v 72 l -76 34 v -72 z" fill="#c4915c" ${s(9)}/>
    <path d="M 100 110 v 72" fill="none" stroke="${OUT}" stroke-width="7"/>
    <path d="M 62 59 l 76 34" fill="none" stroke="#ef6ca8" stroke-width="12"/>`,

  /** Clock, for "at the moment". */
  clock: () => `
    <circle cx="100" cy="104" r="76" fill="#f6eefb" ${s(10)}/>
    <circle cx="100" cy="104" r="60" fill="none" stroke="${OUT}" stroke-width="5" opacity=".35"/>
    <path d="M 100 104 v -42 M 100 104 l 32 20" fill="none" ${s(10)}/>
    <circle cx="100" cy="104" r="9" fill="${OUT}"/>
    <rect x="86" y="14" width="28" height="18" rx="7" fill="#5b4aa0" ${s(8)}/>`,

  /** Crown, for the prima donna. */
  crown: () => `
    <path d="M 22 146 l -4 -86 l 42 34 l 40 -58 l 40 58 l 42 -34 l -4 86 z"
          fill="#ffc955" ${s(10)}/>
    <rect x="22" y="146" width="156" height="26" rx="10" fill="#ffb02e" ${s(9)}/>
    <circle cx="100" cy="48" r="11" fill="#ff4d7e" ${s(7)}/>
    <circle cx="26" cy="58" r="9" fill="#7fd3f2" ${s(6)}/>
    <circle cx="174" cy="58" r="9" fill="#7fd3f2" ${s(6)}/>`,

  /** A pair of eyes in the dark, for "creepy". */
  eyes: () => `
    <ellipse cx="62" cy="100" rx="34" ry="26" fill="#fff" ${s(8)}/>
    <ellipse cx="138" cy="100" rx="34" ry="26" fill="#fff" ${s(8)}/>
    <circle cx="70" cy="102" r="15" fill="#23171f"/>
    <circle cx="146" cy="102" r="15" fill="#23171f"/>
    <circle cx="75" cy="96" r="5" fill="#fff"/>
    <circle cx="151" cy="96" r="5" fill="#fff"/>`,

  /** House, for "home". */
  house: () => `
    <path d="M 100 20 l 84 74 h -168 z" fill="#ef6ca8" ${s(10)}/>
    <rect x="34" y="94" width="132" height="88" rx="8" fill="#f6eefb" ${s(10)}/>
    <rect x="78" y="126" width="44" height="56" rx="6" fill="#5b4aa0" ${s(8)}/>
    <circle cx="113" cy="156" r="5" fill="#ffc955"/>
    <rect x="132" y="120" width="28" height="28" rx="6" fill="#ffd978" ${s(7)}/>`,

  /** A burst of four-point stars, general purpose emphasis. */
  sparkle: (c = '#fff3b0') => `
    <g fill="${c}" ${s(7)}>
      <path d="M 100 26 l 16 48 l 48 16 l -48 16 l -16 48 l -16 -48 l -48 -16 l 48 -16 z"/>
      <path d="M 38 126 l 8 24 l 24 8 l -24 8 l -8 24 l -8 -24 l -24 -8 l 24 -8 z"/>
      <path d="M 162 26 l 7 20 l 20 7 l -20 7 l -7 20 l -7 -20 l -20 -7 l 20 -7 z"/>
    </g>`,
};

export const PROP_NAMES = Object.keys(PROPS);

/** Render one prop's markup. `color` is only read by props that take one. */
export function prop(type, color) {
  const f = PROPS[type];
  if (!f) throw new Error(`unknown prop "${type}" (have: ${PROP_NAMES.join(', ')})`);
  return `<svg class="pr" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"
            style="overflow:visible">${f(color)}</svg>`;
}
