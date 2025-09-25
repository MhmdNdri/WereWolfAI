import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";

// Random names for AI players
const AI_NAMES = [
  "Alex",
  "Jordan",
  "Taylor",
  "Morgan",
  "Casey",
  "Riley",
  "Avery",
  "Quinn",
  "Skyler",
  "Dakota",
  "Rowan",
  "Sage",
  "Logan",
  "Blake",
  "Cameron",
  "Reese",
];

const SetupPhase = () => {
  // playerData can contain: {type: 'human', name: string} or {type: 'ai', aiType: 'grok'|'openai', name: string}
  const [playerData, setPlayerData] = useState([]);
  const setPlayers = useGameStore((state) => state.setPlayers);

  const addPlayer = () => {
    if (playerData.length < 12) {
      setPlayerData([...playerData, { type: "human", name: "" }]);
    }
  };

  const removePlayer = () => {
    if (playerData.length > 0) {
      setPlayerData(playerData.slice(0, -1));
    }
  };

  const updatePlayerName = (index, name) => {
    const newData = [...playerData];
    newData[index] = { ...newData[index], name };
    setPlayerData(newData);
  };

  const addAiPlayer = (aiType) => {
    if (playerData.length >= 12) return;

    // Get available names (not used by other players)
    const usedNames = playerData.map((p) => p.name.toLowerCase());
    const availableNames = AI_NAMES.filter(
      (name) => !usedNames.includes(name.toLowerCase())
    );

    if (availableNames.length === 0) return; // No more names available

    const randomName =
      availableNames[Math.floor(Math.random() * availableNames.length)];

    setPlayerData([
      ...playerData,
      {
        type: "ai",
        aiType,
        name: randomName,
      },
    ]);
  };

  const startGame = () => {
    // Validate players - AI players are automatically valid, human players need names
    const validPlayers = playerData.filter((player) => {
      if (player.type === "ai") return true;
      return player.name.trim() !== "";
    });

    if (validPlayers.length >= 4 && validPlayers.length <= 12) {
      // Convert to format expected by setPlayers
      const playerDataForGame = validPlayers.map((player) => {
        if (player.type === "ai") {
          return {
            name: player.name,
            isAi: true,
            aiType: player.aiType,
          };
        } else {
          return player.name;
        }
      });

      setPlayers(playerDataForGame);
    } else {
      alert(
        "Please have 4-12 valid players (AI players are automatically valid)"
      );
    }
  };

  // Check if AI API keys are configured
  const hasGrokKey = !!process.env.REACT_APP_GROK_API_KEY;
  const hasOpenAIKey = !!process.env.REACT_APP_OPENAI_API_KEY;

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Game Setup</h2>
      <p className="text-lg mb-8 text-gray-300">
        Add 4-12 players (mix of humans and AI) to start the game
      </p>

      {(!hasGrokKey || !hasOpenAIKey) && (
        <div className="bg-yellow-800 border border-yellow-600 rounded-lg p-4 mb-6 max-w-2xl mx-auto">
          <h3 className="text-yellow-300 font-bold mb-2">
            ⚠️ AI Configuration Required
          </h3>
          <p className="text-sm text-yellow-200 mb-2">
            To use AI players, you need to configure API keys in your .env file:
          </p>
          <ul className="text-xs text-yellow-200 text-left">
            {!hasGrokKey && (
              <li>• REACT_APP_GROK_API_KEY for Grok AI players</li>
            )}
            {!hasOpenAIKey && (
              <li>• REACT_APP_OPENAI_API_KEY for OpenAI players</li>
            )}
          </ul>
          <p className="text-xs text-yellow-300 mt-2">
            Copy .env.example to .env and add your API keys.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 max-w-2xl mx-auto">
        {playerData.map((player, index) => (
          <div key={index} className="flex items-center">
            <span className="text-sm text-gray-400 w-16">
              Player {index + 1}:
            </span>
            {player.type === "ai" ? (
              <div className="flex-1 px-3 py-2 bg-gray-700 border border-green-600 rounded flex items-center justify-between">
                <span className="text-green-400 font-medium">
                  🤖 {player.name} (AI-{player.aiType})
                </span>
                <span className="text-xs text-green-300 bg-green-800 px-2 py-1 rounded">
                  AI
                </span>
              </div>
            ) : (
              <input
                type="text"
                value={player.name}
                onChange={(e) => updatePlayerName(index, e.target.value)}
                className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 rounded focus:outline-none focus:border-red-500"
                placeholder={`Enter name for Player ${index + 1}`}
                maxLength={20}
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex justify-center gap-4 mb-8">
        <button
          onClick={removePlayer}
          disabled={playerData.length <= 0}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded"
        >
          Remove Player
        </button>
        <button
          onClick={addPlayer}
          disabled={playerData.length >= 12}
          className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded"
        >
          Add Player
        </button>
        <button
          onClick={() => addAiPlayer("grok")}
          disabled={playerData.length >= 12 || !hasGrokKey}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded flex items-center gap-2"
          title={!hasGrokKey ? "Grok API key not configured" : ""}
        >
          🤖 Add Player (Grok)
        </button>
        <button
          onClick={() => addAiPlayer("openai")}
          disabled={playerData.length >= 12 || !hasOpenAIKey}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded flex items-center gap-2"
          title={!hasOpenAIKey ? "OpenAI API key not configured" : ""}
        >
          🤖 Add Player (OpenAI)
        </button>
      </div>

      <button
        onClick={startGame}
        className="px-8 py-3 bg-blue-600 hover:bg-blue-700 rounded text-xl font-bold"
      >
        Start Game
      </button>

      <div className="mt-8 text-sm text-gray-400">
        <h3 className="font-bold mb-2">Game Rules:</h3>
        <ul className="text-left max-w-2xl mx-auto space-y-1">
          <li>
            • Mafia count: √(players) rounded (special case: 4 players = 1
            Mafia)
          </li>
          <li>• Doctor and Detective appear with 6+ players</li>
          <li>
            • Doctor can save someone each night (not same person twice, each
            player can only be saved once)
          </li>
          <li>• Detective investigates one player per night</li>
          <li>
            • Majority vote sends players to jail, then jail vote eliminates one
          </li>
          <li>
            • Win: Citizens eliminate all Mafia OR Mafia equal/outnumber
            Citizens
          </li>
        </ul>
      </div>
    </div>
  );
};

export default SetupPhase;
