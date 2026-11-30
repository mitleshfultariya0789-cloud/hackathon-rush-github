"use client";

import { GameShell } from "@/components/GameShell";
import { LobbyPhase } from "@/components/LobbyPhase";
import { ProblemPhase } from "@/components/ProblemPhase";
import { StackPhase } from "@/components/StackPhase";
import { FeaturesPhase } from "@/components/FeaturesPhase";
import { BuildingPhase } from "@/components/BuildingPhase";
import { PitchPhase } from "@/components/PitchPhase";
import { JudgingPhase } from "@/components/JudgingPhase";
import { ResultsPhase } from "@/components/ResultsPhase";
import type { Phase } from "@/types";

export default function HomePage() {
  const renderPhase = (phase: Phase, isReadOnly: boolean) => {
    switch (phase) {
      case "lobby":
        return <LobbyPhase isReadOnly={isReadOnly} />;
      case "problem":
        return <ProblemPhase isReadOnly={isReadOnly} />;
      case "stack":
        return <StackPhase isReadOnly={isReadOnly} />;
      case "features":
        return <FeaturesPhase isReadOnly={isReadOnly} />;
      case "building":
        return <BuildingPhase isReadOnly={isReadOnly} />;
      case "pitch":
        return <PitchPhase isReadOnly={isReadOnly} />;
      case "judging":
        return <JudgingPhase isReadOnly={isReadOnly} />;
      case "results":
        return <ResultsPhase />;
    }
  };

  return <GameShell renderPhase={renderPhase} />;
}
