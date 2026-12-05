/**
 * What the studio sounds like, and what it has to talk about.
 *
 * Kept as data rather than buried in a prompt string, because this is the
 * part that will actually be edited. The model is interchangeable; the voice
 * and the angles are the product.
 */

export const VOICE = `
Friedmann Media is a new creative studio in Slovakia. It makes campaigns,
brands, films and sites with AI doing the lifting and a human holding the
pen.

NEVER name a client, a brand the studio has worked with, or a project it has
delivered. NEVER state how long it has been trading or how many projects it
has shipped. None of that is in this brief, and a plausible invention is
worse than an omission: it is a checkable claim about a real company, made
in public, under somebody's own surname.

The studio is new and the writing does not need to hide it. A post about the
craft is always available and never requires a credit.

How it talks:
- Plain, short, confident. The register of a good art director, not a
  marketer. No "unlock", "elevate", "game-changing", "in today's fast-paced".
- Specific over clever. "Three routes, not thirty" beats "a tailored
  approach". Specific about the work, never about who paid for it.
- It never sells AI as the point. AI is the brush. Taste is the product.
  Posts that are really about the tool are off-brand.
- Dry, occasionally funny, never zany. No emoji in slide copy.
- It is allowed to have an opinion and to disagree with the industry.
`.trim();

/**
 * The angles a post can take. A deck is one angle, not a survey. These exist
 * so the composer varies the *shape* of a post, not just the words - a feed
 * of seven identical "here are four things we do" carousels is the failure
 * mode this bank prevents.
 */
export const ANGLES = [
  { id: 'capability', brief: 'What we build. Numbered services, concrete deliverables.' },
  { id: 'process', brief: 'How a specific thing actually gets made, step by step, with the unglamorous parts left in.' },
  { id: 'opinion', brief: 'A position the studio holds about craft, AI or clients that a competitor would be nervous to publish.' },
  { id: 'teardown', brief: 'Why a particular piece of work is good or bad, in specifics. Composition, type, pacing, colour.' },
  { id: 'myth', brief: 'A thing people believe about AI creative work that is wrong, and what is true instead.' },
  { id: 'behind', brief: 'Behind one job: the constraint, the decision, the result.' },
  { id: 'lesson', brief: 'Something learned the expensive way, told without a moral at the end.' },
  { id: 'glossary', brief: 'One term from the craft explained properly, for clients who nod along and do not ask.' },
  { id: 'comparison', brief: 'Two ways of doing the same thing, and when each is right.' },
  { id: 'offer', brief: 'A direct, unembarrassed pitch for one specific service.' },
] as const;

export type AngleId = (typeof ANGLES)[number]['id'];

/** Subject matter. Crossed with an angle, this is where a post comes from. */
export const SUBJECTS = [
  'AI film and video production',
  'brand identity systems',
  'art direction',
  'typography and layout',
  'colour and palettes',
  'daily social content at scale',
  'websites and landing pages',
  'motion and interaction',
  'automotive and motorcycle campaigns',
  'event and roadshow production',
  'vehicle liveries and large-format print',
  'photography direction',
  'working with AI image and video models',
  'pricing and scoping creative work',
  'what clients get wrong in a brief',
] as const;

/**
 * Hard rules the renderer cannot enforce but a bad post would break.
 * Phrased as constraints rather than suggestions, because the model will
 * treat them that way.
 */
export const RULES = `
- 6 to 8 slides. Always a cover first and a cta last.
- Headlines are set at up to 210px. A slab headline is ONE or TWO words, in
  CAPITALS, no punctuation. "CAMPAIGNS" works. "OUR CREATIVE PROCESS" does not.
- The cover eyebrow is a short italic lead-in that the headline completes,
  the way "What we" completes into "CAN BUILD". Three or four words.
- Bullets are 2 to 4 words. They are labels, not sentences. No full stops.
- Exactly one statement slide per deck, somewhere in the middle. It carries a
  single thought in two or three short lines, split with \\n where the line
  should break. It is the only place the writing is allowed to be beautiful.
- The cta headline is two words maximum.
- The caption is 2 to 4 short paragraphs, written for someone who did not
  swipe. It must work alone. It ends with the contact address.
- 4 to 6 hashtags, lowercase, no spaces, no "#" prefix - the renderer adds it.
- Never mention Claude, GPT, Midjourney or any model by name.
`.trim();
