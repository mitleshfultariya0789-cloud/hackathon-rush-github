import {
  ProblemsArraySchema,
  TechsArraySchema,
  FeaturesArraySchema,
  EventsArraySchema,
  JudgesFileSchema,
  SlidesArraySchema,
} from "./schemas";
import type { Problem, TechOption, Feature, GameEvent, PitchSlide } from "@/types";

import rawProblems from "./problems.json";
import rawTechs from "./techs.json";
import rawFeatures from "./features.json";
import rawEvents from "./events.json";
import rawJudges from "./judges.json";
import rawSlides from "./slides.json";

function validate<T>(schema: { parse: (d: unknown) => T }, data: unknown, label: string): T {
  try {
    return schema.parse(data);
  } catch (err) {
    console.error(`[DATA VALIDATION] ${label} failed:`, err);
    throw new Error(`Data validation failed for ${label}`);
  }
}

export const problems: Problem[] = validate(ProblemsArraySchema, rawProblems, "problems");
export const techs: TechOption[] = validate(TechsArraySchema, rawTechs, "techs");
export const features: Feature[] = validate(FeaturesArraySchema, rawFeatures, "features");
export const events: GameEvent[] = validate(EventsArraySchema, rawEvents, "events");
export const judgesConfig = validate(JudgesFileSchema, rawJudges, "judges");
export const slides: PitchSlide[] = validate(SlidesArraySchema, rawSlides, "slides");
