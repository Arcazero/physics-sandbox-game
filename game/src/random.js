// Tumbleworks — a tiny seeded RNG so screenshot scenes and challenge
// layouts are identical every time they are built from the same seed.

/** Mulberry32: small, fast, deterministic for a 32-bit seed. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from an rng. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max) from an rng. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of an array from an rng. */
export function randPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
