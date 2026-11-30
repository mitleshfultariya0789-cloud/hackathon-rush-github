/**
 * Seeded PRNG (xoshiro128** variant)
 * Deterministic: same seed = same sequence.
 */

function splitmix32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    t = t ^ (t >>> 15);
    return (t >>> 0) / 4294967296;
  };
}

export class SeededRNG {
  private next: () => number;

  constructor(seed: number) {
    this.next = splitmix32(seed);
  }

  /** Returns a float in [0, 1) */
  random(): number {
    return this.next();
  }

  /** Returns an integer in [min, max] (inclusive) */
  int(min: number, max: number): number {
    return Math.floor(this.random() * (max - min + 1)) + min;
  }

  /** Pick a random element from an array. Returns undefined for empty arrays. */
  pick<T>(arr: readonly T[]): T | undefined {
    if (arr.length === 0) return undefined;
    return arr[this.int(0, arr.length - 1)];
  }

  /** Shuffle an array in place (Fisher-Yates) */
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Pick n random non-repeating elements */
  sample<T>(arr: readonly T[], n: number): T[] {
    const copy = [...arr];
    this.shuffle(copy);
    return copy.slice(0, Math.min(n, copy.length));
  }

  /** Returns true with given probability (0-1) */
  chance(probability: number): boolean {
    return this.random() < probability;
  }
}

/** Create a seed from a string */
export function seedFromString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash);
}

/** Generate a random seed */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2147483647);
}
