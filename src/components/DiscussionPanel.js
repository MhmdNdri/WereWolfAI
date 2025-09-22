import React from "react";
import { useGameStore } from "../store/gameStore";

const DiscussionPanel = ({ visiblePhases = ["day", "jail"] }) => {
  const day = useGameStore((state) => state.day);
  const players = useGameStore((state) => state.players);
  const discussions = useGameStore((state) => state.discussions);
  const phase = useGameStore((state) => state.phase);
  const jailRound = useGameStore((state) => state.jailRound);

  if (!visiblePhases.includes(phase)) return null;

  const nameById = (id) => players.find((p) => p.id === id)?.name || "Unknown";

  const allItems = discussions.sort((a, b) => {
    // Sort by day first, then by timestamp
    if (a.day !== b.day) return a.day - b.day;
    return new Date(a.timestamp) - new Date(b.timestamp);
  });

  return (
    <aside className="w-full lg:w-1/3 lg:pr-4 mb-6 lg:mb-0">
      <div className="bg-gray-800 rounded-lg border border-gray-700 p-4 h-full">
        <h3 className="text-xl font-bold mb-3 text-yellow-400">
          Discussion Log
        </h3>
        {allItems.length === 0 ? (
          <p className="text-gray-400 text-sm">No messages yet.</p>
        ) : (
          <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-1">
            {allItems.map((entry) => (
              <div key={entry.id} className="bg-gray-700 rounded p-3">
                <div className="text-xs text-gray-300 mb-1">
                  {entry.phase === "day" ? (
                    <span className="text-green-300">Day {entry.day}</span>
                  ) : (
                    <span className="text-red-300">
                      Day {entry.day} · Jail {entry.jailRound}
                    </span>
                  )}
                  <span className="mx-2">•</span>
                  <span className="font-semibold text-white">
                    {nameById(entry.playerId)}
                  </span>
                </div>
                <div className="text-sm text-white whitespace-pre-wrap break-words">
                  {entry.text}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

export default DiscussionPanel;
