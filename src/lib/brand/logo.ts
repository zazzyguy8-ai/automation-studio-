/**
 * Friedmann Media marks.
 *
 * Four candidates. Each is a single-colour SVG with no strokes and no gradients,
 * because the mark has to survive a 30px watermark, a favicon, embroidery and a
 * one-colour print without a second version existing. `currentColor` is never
 * used: the colour is passed in, so a caller cannot forget to set it and ship a
 * black mark onto a black slide.
 */

import { BRAND } from './tokens';

export type MarkId = 'lineage' | 'monolith' | 'signal' | 'aperture' | 'arc';

export const MARK_IDS: MarkId[] = ['lineage', 'monolith', 'signal', 'aperture', 'arc'];

export const MARK_NOTES: Record<MarkId, string> = {
  lineage:
    'The existing Friedmann Production wedge, carrying an F instead of FP. Keeps fifteen years of recognition and drops the chrome.',
  monolith:
    'The letter F as three slabs, the lower arm pulled short. Plainest and most confident; reads instantly at any size.',
  signal:
    'Five rising bars - a level meter. Says media and momentum with no letterform, and survives being 16px tall.',
  aperture:
    'A lens with a diamond cut out of it. The most abstract of the four, and the one that looks least like an agency logo.',
  arc: 'A ruled stem and a drawn curve in one shape: the machine edge and the hand, which is the whole pitch.',
};

/** Paths are authored on a 100x100 grid, so every mark scales identically. */
function paths(id: MarkId): string {
  switch (id) {
    // The downward wedge is the shape clients already know from Friedmann
    // Production. evenodd cuts the F out of it, so the mark stays one colour
    // where the original needed a chrome gradient to read.
    case 'lineage':
      // The F is deliberately small and high in the wedge. A larger one fills
      // the taper and the counters close up below about 20px, which is the
      // size this mark spends most of its life at.
      return `
        <path fill-rule="evenodd" d="M4 8H96L50 92ZM34 22H68V34H48V41H62V53H48V64H34Z"/>`;

    case 'monolith':
      return `
        <rect x="10" y="8" width="21" height="84" rx="3"/>
        <rect x="31" y="8" width="59" height="21" rx="3"/>
        <rect x="31" y="40" width="41" height="21" rx="3"/>`;

    case 'signal':
      return `
        <rect x="10" y="66" width="12" height="28" rx="5"/>
        <rect x="29" y="48" width="12" height="46" rx="5"/>
        <rect x="48" y="30" width="12" height="64" rx="5"/>
        <rect x="67" y="12" width="12" height="82" rx="5"/>
        <rect x="86" y="40" width="12" height="54" rx="5"/>`;

    // evenodd turns the inner shape into a hole rather than a second fill, so
    // the mark stays one colour and works as a knockout on any surface.
    case 'aperture':
      return `
        <path fill-rule="evenodd" d="M50 4a46 46 0 1 1 0 92 46 46 0 0 1 0-92Zm0 22L26 50l24 24 24-24Z"/>`;

    case 'arc':
      return `
        <rect x="8" y="8" width="20" height="84" rx="3"/>
        <path d="M28 36a56 56 0 0 1 56 56H64a36 36 0 0 0-36-36Z"/>`;
  }
}

/** One flat colour, no strokes: safe to knock out of any surface. */
export function markSvg(color: string, id: MarkId = BRAND.mark, size?: number): string {
  const dim = size ? ` width="${size}" height="${size}"` : '';
  return `<svg viewBox="0 0 100 100"${dim} fill="${color}" xmlns="http://www.w3.org/2000/svg">${paths(id)}</svg>`;
}

/** Mark plus wordmark, for a header or a letterhead. */
export function lockupSvg(color: string, id: MarkId = BRAND.mark): string {
  return `<span style="display:inline-flex;align-items:center;gap:.42em">
    ${markSvg(color, id)}
    <span style="font-weight:700;letter-spacing:-.025em">Friedmann <span style="font-weight:400;opacity:.72">Media</span></span>
  </span>`;
}
