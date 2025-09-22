import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";

const SetupPhase = () => {
  const [playerNames, setPlayerNames] = useState(["", "", "", ""]);
  const setPlayers = useGameStore((state) => state.setPlayers);

  const addPlayer = () => {
    if (playerNames.length < 12) {
      setPlayerNames([...playerNames, ""]);
    }
  };

  const removePlayer = () => {
    if (playerNames.length > 4) {
      setPlayerNames(playerNames.slice(0, -1));
    }
  };

  const updatePlayerName = (index, name) => {
    const newNames = [...playerNames];
    newNames[index] = name;
    setPlayerNames(newNames);
  };

  const startGame = () => {
    const validNames = playerNames.filter((name) => name.trim() !== "");
    if (validNames.length >= 4 && validNames.length <= 12) {
      setPlayers(validNames);
    } else {
      alert("Please enter 4-12 player names");
    }
  };

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Game Setup</h2>
      <p className="text-lg mb-8 text-gray-300">
        Enter 4-12 player names to start the game
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 max-w-2xl mx-auto">
        {playerNames.map((name, index) => (
          <div key={index} className="flex items-center">
            <span className="text-sm text-gray-400 w-16">
              Player {index + 1}:
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => updatePlayerName(index, e.target.value)}
              className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 rounded focus:outline-none focus:border-red-500"
              placeholder={`Enter name for Player ${index + 1}`}
              maxLength={20}
            />
          </div>
        ))}
      </div>

      <div className="flex justify-center gap-4 mb-8">
        <button
          onClick={removePlayer}
          disabled={playerNames.length <= 4}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded"
        >
          Remove Player
        </button>
        <button
          onClick={addPlayer}
          disabled={playerNames.length >= 12}
          className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded"
        >
          Add Player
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

