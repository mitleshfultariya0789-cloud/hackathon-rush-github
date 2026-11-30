import { describe, it, expect } from "vitest";
import { SeededRNG, seedFromString, randomSeed } from "@/lib/rng";

describe("SeededRNG Module (lib/rng.ts)", () => {
  it("produces deterministic floats and ints for identical seeds and different sequences for different seeds", () => {
    const a = new SeededRNG(2026);
    const b = new SeededRNG(2026);
    const c = new SeededRNG(9090);

    const seqA: number[] = [];
    const seqC: number[] = [];
    for (let i = 0; i < 20; i++) {
      const rA = a.random();
      const rB = b.random();
      const rC = c.random();
      expect(rA).toBe(rB);
      expect(a.int(1, 50)).toBe(b.int(1, 50));
      seqA.push(rA);
      seqC.push(rC);
    }
    expect(seqA).not.toEqual(seqC);
  });

  it("int(min, max) stays strictly within inclusive bounds", () => {
    const rng = new SeededRNG(99);
    for (let i = 0; i < 100; i++) {
      const val = rng.int(3, 7);
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThanOrEqual(7);
    }
  });

  it("pick returns undefined for empty arrays and valid elements otherwise", () => {
    const rng = new SeededRNG(123);
    expect(rng.pick([])).toBeUndefined();
    const items = ["a", "b", "c"];
    for (let i = 0; i < 20; i++) {
      expect(items).toContain(rng.pick(items));
    }
  });

  it("shuffle and sample preserve elements without duplication", () => {
    const rng = new SeededRNG(777);
    const original = [1, 2, 3, 4, 5, 6];
    const sampled = rng.sample(original, 4);
    expect(sampled.length).toBe(4);
    expect(new Set(sampled).size).toBe(4);

    const cloned = [...original];
    rng.shuffle(cloned);
    expect(cloned.sort()).toEqual(original.sort());
  });

  it("chance respects 0 and 1 boundary probabilities", () => {
    const rng = new SeededRNG(555);
    for (let i = 0; i < 20; i++) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  it("seedFromString and randomSeed produce valid non-negative integers", () => {
    expect(seedFromString("codesprint")).toBe(seedFromString("codesprint"));
    expect(seedFromString("codesprint")).not.toBe(seedFromString("other"));
    const s = randomSeed();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
  });
});
