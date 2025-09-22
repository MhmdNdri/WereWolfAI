import React from "react";
import { useGameStore, PHASES } from "./store/gameStore";
import SetupPhase from "./components/SetupPhase";
import DayPhase from "./components/DayPhase";
import NightPhase from "./components/NightPhase";
import VotingPhase from "./components/VotingPhase";
import JailPhase from "./components/JailPhase";
import GameOverPhase from "./components/GameOverPhase";

function App() {
  const phase = useGameStore((state) => state.phase);

  const renderCurrentPhase = () => {
    switch (phase) {
      case PHASES.SETUP:
        return <SetupPhase />;
      case PHASES.DAY:
        return <DayPhase />;
      case PHASES.NIGHT:
        return <NightPhase />;
      case PHASES.VOTING:
        return <VotingPhase />;
      case PHASES.JAIL:
        return <JailPhase />;
      case PHASES.GAME_OVER:
        return <GameOverPhase />;
      default:
        return <SetupPhase />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-center mb-8 text-red-500">
          🐺 Werewolf Game 🐺
        </h1>
        {renderCurrentPhase()}
      </div>
    </div>
  );
}

export default App;
