import React from "react";
import { useGameStore } from "../store/gameStore";

const GameOverPhase = () => {
  const winner = useGameStore((state) => state.winner);
  const players = useGameStore((state) => state.players);
  const resetGame = useGameStore((state) => state.resetGame);

  const alivePlayers = players.filter((p) => p.isAlive);
  const deadPlayers = players.filter((p) => !p.isAlive);

  const handlePlayAgain = () => {
    resetGame();
  };

  return (
    <div className="text-center">
      <div className="mb-8">
        <h2 className="text-4xl font-bold mb-4">Game Over!</h2>
        <div className="text-6xl mb-4">
          {winner === "Citizens" ? "👨‍👩‍👧‍👦" : "🐺"}
        </div>
        <h3 className="text-3xl font-bold text-yellow-400 mb-2">
          {winner} Win!
        </h3>
        <p className="text-lg text-gray-300">
          {winner === "Citizens"
            ? "The town has successfully eliminated all the Mafia!"
            : "The Mafia have taken control of the town!"}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 max-w-4xl mx-auto">
        {/* Survivors */}
        <div className="bg-gray-800 p-6 rounded-lg">
          <h4 className="text-2xl font-bold mb-4 text-green-400">
            🎉 Survivors
          </h4>
          {alivePlayers.length > 0 ? (
            <div className="space-y-2">
              {alivePlayers.map((player) => (
                <div
                  key={player.id}
                  className="flex justify-between items-center bg-gray-700 p-3 rounded"
                >
                  <span className="font-semibold">{player.name}</span>
                  <span
                    className={`px-2 py-1 rounded text-sm ${
                      player.role === "Mafia"
                        ? "bg-red-600"
                        : player.role === "Doctor"
                        ? "bg-blue-600"
                        : player.role === "Detective"
                        ? "bg-purple-600"
                        : "bg-green-600"
                    }`}
                  >
                    {player.role}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-400 italic">No survivors</p>
          )}
        </div>

        {/* Casualties */}
        <div className="bg-gray-800 p-6 rounded-lg">
          <h4 className="text-2xl font-bold mb-4 text-red-400">
            💀 Casualties
          </h4>
          {deadPlayers.length > 0 ? (
            <div className="space-y-2">
              {deadPlayers.map((player) => (
                <div
                  key={player.id}
                  className="flex justify-between items-center bg-gray-700 p-3 rounded opacity-75"
                >
                  <span className="font-semibold line-through">
                    {player.name}
                  </span>
                  <span
                    className={`px-2 py-1 rounded text-sm ${
                      player.role === "Mafia"
                        ? "bg-red-600"
                        : player.role === "Doctor"
                        ? "bg-blue-600"
                        : player.role === "Detective"
                        ? "bg-purple-600"
                        : "bg-green-600"
                    }`}
                  >
                    {player.role}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-400 italic">No casualties</p>
          )}
        </div>
      </div>

      {/* Game Statistics */}
      <div className="bg-gray-800 p-6 rounded-lg mb-8 max-w-2xl mx-auto">
        <h4 className="text-xl font-bold mb-4">📊 Game Statistics</h4>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-400">Total Players:</span>
            <span className="ml-2 font-semibold">{players.length}</span>
          </div>
          <div>
            <span className="text-gray-400">Survivors:</span>
            <span className="ml-2 font-semibold text-green-400">
              {alivePlayers.length}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Mafia Players:</span>
            <span className="ml-2 font-semibold text-red-400">
              {players.filter((p) => p.role === "Mafia").length}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Special Roles:</span>
            <span className="ml-2 font-semibold text-blue-400">
              {
                players.filter(
                  (p) => p.role === "Doctor" || p.role === "Detective"
                ).length
              }
            </span>
          </div>
        </div>
      </div>

      <button
        onClick={handlePlayAgain}
        className="px-8 py-4 bg-blue-600 hover:bg-blue-700 rounded-lg text-xl font-bold transition-colors"
      >
        🎮 Play Again
      </button>
    </div>
  );
};

export default GameOverPhase;
