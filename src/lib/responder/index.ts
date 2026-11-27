/**
 * Missed call -> text back, for SK/CZ workshops.
 *
 * Start at `buildPlan`: shop details in, a complete install plan out - the
 * texts with their real SMS cost, what blocks the install, the steps to do it
 * on the handset, the vendor-neutral rule spec, and the sales kit to sell it.
 *
 * See `types.ts` for why this does not use template C's Twilio architecture.
 */
export { buildPlan, type BuildOptions, type BuildResult } from './build';
export { reviewShop, reviewText } from './gate';
export { headroom, isGsm7, measure, nonGsmChars, toGsm7, toPlain } from './gsm';
export {
  DAY_NAMES, classify, defaultHours, hhmm, isoDay, minuteOfWeek, nextOpen,
  slovakDate, slovakReopenPhrase, validateHours,
} from './hours';
export { guardrails, installSteps, ruleSpec } from './install';
export { parseExclusions, parsePhone, smsBlocker, type Country, type ParsedPhone } from './phone';
export { personalize } from './personalize';
export { salesKit } from './sales';
export { compose, composeAll, windowLabel } from './templates';
export * from './types';
