import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Why this module exists, and why it is not template C               */
/* ------------------------------------------------------------------ */

/**
 * Missed call -> text back, built for Slovakia, running on the shop's own phone.
 *
 * Template C in `blueprint/templates.ts` models this with Telnyx/Twilio. That
 * architecture does not work in this market, and the reason is worth writing
 * down because it is invisible until the first client asks why nobody replies:
 *
 *   Slovak operators do not support international longcode sender IDs. Twilio
 *   delivers the message but the sender is rewritten to a generic alphanumeric
 *   ID outside Twilio's platform, and an alphanumeric sender is ONE-WAY. The
 *   customer physically cannot reply.
 *
 * The whole product is the reply. So the mechanism runs on the shop's own
 * Android handset: the SMS leaves their real number, the answer lands in their
 * own inbox, the SMS is inside their existing tariff, and there is no sender
 * registration to do. What it costs us is a hard dependency on one device
 * staying awake - which is what `install.ts` is about.
 *
 * iPhone cannot do this at all (iOS does not allow an app to send an SMS
 * unattended), so an iPhone shop is disqualified at intake rather than sold
 * something that will not work.
 */

export const TRADES = [
  'autoservis',
  'pneuservis',
  'karoseria',
  'autosklo',
  'odtahova',
] as const;
export type Trade = (typeof TRADES)[number];

export const TRADE_LABELS: Record<Trade, string> = {
  autoservis: 'Autoservis',
  pneuservis: 'Pneuservis',
  karoseria: 'Karoséria / lakovňa',
  autosklo: 'Autosklo',
  odtahova: 'Odťahová služba',
};

/** What the shop asks the caller for. Drives the question in the SMS. */
export const TRADE_ASK: Record<Trade, string> = {
  autoservis: 'značku auta a čo potrebujete',
  pneuservis: 'rozmer pneumatík a kedy by ste prišli',
  karoseria: 'čo je poškodené a značku auta',
  autosklo: 'značku auta a ktoré sklo',
  odtahova: 'kde ste a aké auto',
};

export const DEVICE_PLATFORMS = ['android'] as const;

/** The four moments a missed call can land in. Each gets its own text. */
export const SCENARIOS = ['open_busy', 'after_hours', 'closed_day', 'holiday'] as const;
export type Scenario = (typeof SCENARIOS)[number];

export const SCENARIO_LABELS: Record<Scenario, string> = {
  open_busy: 'Otvorené, ale ruky v aute',
  after_hours: 'Po zatváracích hodinách',
  closed_day: 'Zatvorený deň (víkend)',
  holiday: 'Sviatky / dovolenka',
};

/**
 * Three voices for the same message.
 *
 * This exists because the owner picks, not us. A shop that answers the phone
 * with "Autoservis Hronec, dobrý deň" will not send a chatty text, and one that
 * answers "no haló" will not send a formal one. Offering one text and calling it
 * best practice is how you lose the install on the first read-through.
 */
export const TONES = ['kratky', 'ludsky', 'vecny'] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABELS: Record<Tone, string> = {
  kratky: 'Krátky — len to podstatné',
  ludsky: 'Ľudský — s omluvou, trochu teplejší',
  vecny: 'Vecný — za firmu, bez osobného tónu',
};

/* ------------------------------------------------------------------ */
/* Opening hours                                                       */
/* ------------------------------------------------------------------ */

/**
 * Minutes from midnight, local wall clock, as the owner reads them off their
 * own door. No timezone maths: the rule runs on a handset that is already in
 * local time, and converting here would only create a second source of truth.
 */
export const DayHoursSchema = z.object({
  /** 0 = Monday ... 6 = Sunday. ISO order, because Slovak weeks start Monday. */
  day: z.number().int().min(0).max(6),
  /** null,null = closed all day. */
  open_min: z.number().int().min(0).max(1439).nullable(),
  close_min: z.number().int().min(0).max(1439).nullable(),
});
export type DayHours = z.infer<typeof DayHoursSchema>;

export const HolidayClosureSchema = z.object({
  /** Inclusive first closed day, ISO date. */
  from: z.string(),
  /** Inclusive last closed day, ISO date. */
  to: z.string(),
  /** First working day after, ISO date — what the SMS promises. */
  reopen_on: z.string(),
});
export type HolidayClosure = z.infer<typeof HolidayClosureSchema>;

/* ------------------------------------------------------------------ */
/* Intake                                                              */
/* ------------------------------------------------------------------ */

export const ShopInputSchema = z.object({
  /** As it is written on the building. Goes verbatim into every SMS. */
  name: z.string().min(2).max(60),
  trade: z.enum(TRADES),
  city: z.string().min(2).max(40),
  /** The number customers dial. Normalised to E.164 by `phone.ts`. */
  phone: z.string().min(6),
  /** Owner's first name, for the call script only — never for the SMS. */
  owner_first_name: z.string().max(40).nullable().default(null),
  /**
   * Android or iPhone on the business number.
   *
   * Not a preference. An iPhone cannot run this, and selling it anyway is how
   * you get a refund and a bad word in a small town.
   */
  device: z.enum(['android', 'iphone', 'unknown']).default('unknown'),
  hours: z.array(DayHoursSchema).length(7),
  holiday: HolidayClosureSchema.nullable().default(null),
  /** How fast they are willing to promise a callback, in plain words. */
  callback_promise: z.string().min(2).max(40).default('do hodiny'),
  /** Optional second number for genuine emergencies (tow, breakdown). */
  emergency_phone: z.string().nullable().default(null),
  /** Optional booking/price page to drop into the text. */
  link: z.string().nullable().default(null),
  /** Numbers that must never receive the auto-reply (suppliers, own mobiles). */
  excluded_numbers: z.array(z.string()).default([]),
  /** Seconds between the missed call and the SMS. */
  delay_seconds: z.number().int().min(5).max(300).default(30),
  build_fee_eur: z.number().min(0).default(200),
  monthly_fee_eur: z.number().min(0).default(120),
  /** ISO date the monthly fee starts. The December offer sets this to 1 Feb. */
  monthly_starts_on: z.string().nullable().default(null),
});
export type ShopInput = z.infer<typeof ShopInputSchema>;

/* ------------------------------------------------------------------ */
/* Output                                                              */
/* ------------------------------------------------------------------ */

export const EncodingSchema = z.object({
  /** 'gsm7' = 160 chars a part. 'ucs2' = 70, which is what diacritics cost. */
  encoding: z.enum(['gsm7', 'ucs2']),
  chars: z.number().int(),
  /** Billed septets/code units, extension chars already counted double. */
  units: z.number().int(),
  segments: z.number().int(),
  /** Characters that forced UCS-2, de-duplicated and in order of appearance. */
  forced_by: z.array(z.string()),
});
export type Encoding = z.infer<typeof EncodingSchema>;

export const ReplyVariantSchema = z.object({
  scenario: z.enum(SCENARIOS),
  tone: z.enum(TONES),
  /** Written the way a Slovak would write it, diacritics and all. */
  text: z.string(),
  /** The same message with only the non-GSM-7 characters folded down. */
  text_gsm: z.string(),
  original: EncodingSchema,
  gsm: EncodingSchema,
  /** Which of the two we recommend sending, and why. */
  recommended: z.enum(['text', 'text_gsm']),
  recommendation_reason: z.string(),
  /** Extras (emergency number, link) dropped because they did not fit. */
  omitted: z.array(z.string()),
  /** Empty means the gate passed. Anything here blocks selection. */
  problems: z.array(z.string()),
  /** 'template' or the model id, so a Claude-written line is never mistaken
   *  for one we can vouch for. */
  written_by: z.string(),
});
export type ReplyVariant = z.infer<typeof ReplyVariantSchema>;

export const InstallStepSchema = z.object({
  key: z.string(),
  title: z.string(),
  /** What to actually do, on the handset, in order. */
  detail: z.string(),
  /** Why it matters. Steps without a reason get skipped by whoever installs. */
  why: z.string(),
  test: z.object({ how: z.string(), expect: z.string() }),
  /** True for the steps that silently kill the rule weeks later. */
  critical: z.boolean(),
});
export type InstallStep = z.infer<typeof InstallStepSchema>;

export const RuleSpecSchema = z.object({
  version: z.literal(1),
  shop: z.object({ name: z.string(), phone_e164: z.string(), city: z.string() }),
  device: z.object({ platform: z.enum(DEVICE_PLATFORMS) }),
  trigger: z.object({
    type: z.literal('missed_call'),
    include_rejected: z.boolean(),
    include_private_numbers: z.boolean(),
    excluded_numbers: z.array(z.string()),
  }),
  delay_seconds: z.number().int(),
  messages: z.array(z.object({
    scenario: z.enum(SCENARIOS),
    /** Human-readable window this text covers. */
    when: z.string(),
    text: z.string(),
    segments: z.number().int(),
  })),
  guards: z.object({
    once_per_number_hours: z.number().int(),
    skip_known_contacts: z.boolean(),
    skip_private_numbers: z.boolean(),
    allowed_prefixes: z.array(z.string()),
  }),
});
export type RuleSpec = z.infer<typeof RuleSpecSchema>;

export const SalesKitSchema = z.object({
  /** What to say on the phone, with this shop's details already in it. */
  call_script: z.array(z.object({ beat: z.string(), say: z.string() })),
  objections: z.array(z.object({ says: z.string(), answer: z.string() })),
  follow_ups: z.array(z.object({ day: z.number().int(), channel: z.string(), text: z.string() })),
  demo_scenes: z.array(z.object({ t: z.string(), on_screen: z.string(), say: z.string() })),
  quote: z.object({
    build_fee_eur: z.number(),
    monthly_fee_eur: z.number(),
    monthly_starts_on: z.string().nullable(),
    one_liner: z.string(),
  }),
});
export type SalesKit = z.infer<typeof SalesKitSchema>;

/**
 * What a call landing right now would get.
 *
 * Operator-facing only, and deliberately NOT part of any message: it is the
 * line you read out while standing in the workshop ("zavolajte mi teraz na
 * svoje číslo a nezdvihnite"), and the sanity check that the hours were
 * entered the way the owner meant them.
 */
export const PreviewSchema = z.object({
  scenario: z.enum(SCENARIOS),
  at: z.string(),
  /** Relative and therefore safe here, unlike inside an SMS. */
  next_open: z.string().nullable(),
});
export type Preview = z.infer<typeof PreviewSchema>;

export const ResponderPlanSchema = z.object({
  shop: ShopInputSchema,
  phone_e164: z.string(),
  preview: PreviewSchema,
  /** Blocking reasons the shop cannot be installed at all (e.g. iPhone). */
  blockers: z.array(z.string()),
  variants: z.array(ReplyVariantSchema),
  /** One chosen variant per scenario — the default selection in the UI. */
  selected: z.record(z.string()),
  install: z.array(InstallStepSchema),
  rule: RuleSpecSchema,
  guardrails: z.array(z.string()),
  sales: SalesKitSchema,
  written_by: z.string(),
  created_at: z.string(),
});
export type ResponderPlan = z.infer<typeof ResponderPlanSchema>;
