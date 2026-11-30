import type { Meters } from "@/types";

export interface QAQuestion {
  judgeName: string;
  judgeType: "technical" | "business" | "design";
  question: string;
  options: Array<{
    label: string;
    effects: Partial<Meters>;
  }>;
}

export const QA_QUESTIONS: QAQuestion[] = [
  {
    judgeName: "Dr. Chen",
    judgeType: "technical",
    question:
      "How does your architecture handle sudden traffic spikes or third-party API outages during a live user session?",
    options: [
      {
        label:
          "We implemented graceful fallbacks, cached responses, and strict input validation.",
        effects: { feasibility: 6, execution: 4 },
      },
      {
        label:
          "We rely on our cloud provider's default auto-scaling and retry later.",
        effects: { feasibility: 1 },
      },
      {
        label:
          "Honestly, that's post-hackathon scope — we focused purely on UI speed.",
        effects: { feasibility: -4, pitch: -2 },
      },
    ],
  },
  {
    judgeName: "Sarah Kim",
    judgeType: "business",
    question:
      "Who is your exact first paying customer, and why won't an incumbent copy this next month?",
    options: [
      {
        label:
          "Mid-market teams with a clear ROI metric — our workflow integration creates switching costs.",
        effects: { b2b: 7, pitch: 3 },
      },
      {
        label:
          "We'll launch freemium on a public launch board and figure out enterprise pricing later.",
        effects: { b2b: 1, pitch: 2 },
      },
      {
        label:
          "Everyone is our customer! Viral word-of-mouth will carry us.",
        effects: { b2b: -5 },
      },
    ],
  },
  {
    judgeName: "Marcus Rivera",
    judgeType: "design",
    question:
      "Walk me through the hardest UX trade-off you made to keep the onboarding under 60 seconds.",
    options: [
      {
        label:
          "We cut secondary settings into progressive disclosure so users hit the 'aha' moment in 2 clicks.",
        effects: { pitch: 7, execution: 2 },
      },
      {
        label:
          "We followed standard dashboard templates so users already feel familiar.",
        effects: { pitch: 2 },
      },
      {
        label:
          "We tried to fit every power feature on the main screen for completeness.",
        effects: { pitch: -4 },
      },
    ],
  },
];
