/** Pure 16-step pattern transforms behind the sequencer's pattern tools. */
export const STEPS = 16;
/** Rotate a pattern: positive `by` moves every hit later, wrapping around the bar. */
export const shiftPattern = (pattern, by) => pattern.map((_, i) => pattern[((i - by) % pattern.length + pattern.length) % pattern.length]);
/** Spread `hits` onsets as evenly as possible across the bar (a Euclidean rhythm starting on step 1). */
export function euclidPattern(hits, steps = STEPS) {
  if (!Number.isInteger(hits) || hits < 0 || hits > steps) throw new RangeError(`Hits must be a whole number from 0 to ${steps}.`);
  return Array.from({length: steps}, (_, i) => i * hits % steps < hits);
}
// Chance of a hit per step, shaped so a random lane still sounds like its role.
const PROFILES = {
  kick: step => step % 4 === 0 ? .85 : step % 2 === 0 ? .18 : .08,
  snare: step => step % 8 === 4 ? .9 : step % 2 ? .1 : .05,
  hat: step => step % 4 === 2 ? .85 : step % 2 === 0 ? .5 : .3,
  bass: step => step % 4 === 0 ? .6 : .35,
  lead: step => step % 4 === 0 ? .4 : .28,
  pad: step => step % 8 === 0 ? .7 : step % 4 === 0 ? .2 : 0
};
/** A fresh lane-appropriate pattern; `random` returns numbers in [0, 1). */
export function randomPattern(lane, random = Math.random, steps = STEPS) {
  if (!Object.prototype.hasOwnProperty.call(PROFILES, lane)) throw new RangeError(`Unknown lane: ${lane}`);
  return Array.from({length: steps}, (_, i) => random() < PROFILES[lane](i));
}
