import { describe, it, expect } from "vitest";
import {
  problems,
  techs,
  features,
  events,
  judgesConfig,
  slides,
} from "@/data";
import {
  ProblemsArraySchema,
  TechsArraySchema,
  FeaturesArraySchema,
  EventsArraySchema,
  JudgesFileSchema,
  SlidesArraySchema,
} from "@/data/schemas";

describe("Game Data Integrity (data/*.json)", () => {
  it("all JSON files pass their Zod schemas", () => {
    expect(() => ProblemsArraySchema.parse(problems)).not.toThrow();
    expect(() => TechsArraySchema.parse(techs)).not.toThrow();
    expect(() => FeaturesArraySchema.parse(features)).not.toThrow();
    expect(() => EventsArraySchema.parse(events)).not.toThrow();
    expect(() => JudgesFileSchema.parse(judgesConfig)).not.toThrow();
    expect(() => SlidesArraySchema.parse(slides)).not.toThrow();
  });

  it("all IDs are unique within each dataset", () => {
    expect(new Set(problems.map((p) => p.id)).size).toBe(problems.length);
    expect(new Set(techs.map((t) => t.id)).size).toBe(techs.length);
    expect(new Set(features.map((f) => f.id)).size).toBe(features.length);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length);
    expect(new Set(judgesConfig.judges.map((j) => j.name)).size).toBe(3);
  });

  it("has no empty strings or negative hours/risks/values", () => {
    for (const p of problems) {
      expect(p.id.trim().length).toBeGreaterThan(0);
      expect(p.domain.trim().length).toBeGreaterThan(0);
      expect(p.title.trim().length).toBeGreaterThan(0);
      expect(p.description.trim().length).toBeGreaterThan(0);
      expect(p.stretchObjective.trim().length).toBeGreaterThan(0);
      expect(p.suggestedTech.length).toBeGreaterThan(0);
    }

    for (const t of techs) {
      expect(t.id.trim().length).toBeGreaterThan(0);
      expect(t.name.trim().length).toBeGreaterThan(0);
      expect(t.note.trim().length).toBeGreaterThan(0);
      expect(t.risk).toBeGreaterThanOrEqual(0);
      expect(t.risk).toBeLessThanOrEqual(100);
    }

    for (const f of features) {
      expect(f.id.trim().length).toBeGreaterThan(0);
      expect(f.name.trim().length).toBeGreaterThan(0);
      expect(f.hours).toBeGreaterThan(0);
      expect(f.value).toBeGreaterThanOrEqual(1);
      expect(f.value).toBeLessThanOrEqual(10);
    }

    for (const e of events) {
      expect(e.id.trim().length).toBeGreaterThan(0);
      expect(e.title.trim().length).toBeGreaterThan(0);
      expect(e.text.trim().length).toBeGreaterThan(0);
      expect(e.choices.length).toBeGreaterThanOrEqual(2);
      for (const c of e.choices) {
        expect(c.label.trim().length).toBeGreaterThan(0);
      }
    }

    for (const s of slides) {
      expect(s.id.trim().length).toBeGreaterThan(0);
      expect(s.title.trim().length).toBeGreaterThan(0);
      expect(s.content.trim().length).toBeGreaterThan(0);
      expect(s.icon.trim().length).toBeGreaterThan(0);
    }
  });
});
