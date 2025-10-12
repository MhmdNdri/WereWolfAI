import React, { useState, useEffect } from "react";
import { useGameStore } from "../store/gameStore";
import { getAIManager } from "../ai/AIManager";

const VotingPhase = () => {
  const [currentVoterIndex, setCurrentVoterIndex] = useState(0);
  const [showVoterRole, setShowVoterRole] = useState(false);
  const [isProcessingAi, setIsProcessingAi] = useState(false);
  const [showVotingResults, setShowVotingResults] = useState(false);

  const players = useGameStore((state) => state.players);
  const aiPlayers = useGameStore((state) => state.aiPlayers);
  const votes = useGameStore((state) => state.votes);
  const addVote = useGameStore((state) => state.addVote);
  const processVoting = useGameStore((state) => state.processVoting);

  const alivePlayers = players.filter((p) => p.isAlive);
  const currentVoter = alivePlayers[currentVoterIndex];
  const currentVoterVotes = votes[currentVoter?.id] || [];

  const handleVoteToggle = (targetId) => {
    addVote(currentVoter.id, targetId);
  };

  const nextVoter = () => {
    if (currentVoterIndex < alivePlayers.length - 1) {
      setCurrentVoterIndex(currentVoterIndex + 1);
      setShowVoterRole(false);
    } else {
      // All players have voted, show results for manual confirmation
      setShowVotingResults(true);
    }
  };

  const previousVoter = () => {
    if (currentVoterIndex > 0) {
      setCurrentVoterIndex(currentVoterIndex - 1);
      setShowVoterRole(false);
    }
  };

  const getVoteCount = (playerId) => {
    return Object.values(votes).reduce((count, playerVotes) => {
      return count + (playerVotes.includes(playerId) ? 1 : 0);
    }, 0);
  };

  const majorityThreshold = Math.floor(alivePlayers.length / 2) + 1;

  // Auto-handle AI voting
  useEffect(() => {
    console.log(
      `VotingPhase useEffect triggered for voter ${currentVoterIndex}:`,
      {
        currentVoter: currentVoter?.name,
        hasVotes: currentVoter
          ? votes[currentVoter.id]?.length || 0
          : "no voter",
        isProcessingAi,
        aiPlayersCount: aiPlayers.length,
      }
    );

    const processAiVote = async () => {
      if (!currentVoter || isProcessingAi) return;

      // Check if current voter has already voted
      const currentVotes = votes[currentVoter.id] || [];
      if (currentVotes.length > 0) return; // Already voted

      const gameState = {
        players,
        aiPlayers,
        discussions: [],
        day: 0,
        phase: "voting",
      };
      const aiManager = getAIManager(gameState);

      console.log("🗳️ Voting Turn Check:", {
        playerName: currentVoter.name,
        playerId: currentVoter.id,
        playerIsAiProperty: currentVoter.isAi,
        aiManagerSaysIsAi: aiManager.isPlayerAi(currentVoter.id),
      });

      // ✅ FIX: Check player object's isAi property directly
      if (currentVoter.isAi && aiManager.isPlayerAi(currentVoter.id)) {
        console.log(
          `Processing AI vote for ${currentVoter.name} (ID: ${currentVoter.id})`
        );
        console.log(`AI Players in game:`, aiPlayers);
        setIsProcessingAi(true);
        try {
          const targetIds = await aiManager.handleVoting(currentVoter.id);
          console.log(`${currentVoter.name} AI decision result:`, targetIds);
          if (targetIds && targetIds.length > 0) {
            console.log(`${currentVoter.name} votes for players:`, targetIds);
            // AI makes their votes (can vote for multiple players)
            targetIds.forEach((targetId) => {
              console.log(
                `Adding vote: ${currentVoter.id} votes for ${targetId}`
              );
              addVote(currentVoter.id, targetId);
            });
            console.log(
              "Votes after AI voting:",
              JSON.stringify(votes, null, 2)
            );
            // Force a re-render to show updated vote counts
            setTimeout(() => {
              console.log("Vote counts after AI vote:");
              alivePlayers.forEach((player) => {
                console.log(`${player.name}: ${getVoteCount(player.id)} votes`);
              });
            }, 100);
            // Move to next voter after a brief delay
            setTimeout(() => {
              console.log("Moving to next voter after AI vote");
              if (currentVoterIndex < alivePlayers.length - 1) {
                setCurrentVoterIndex(currentVoterIndex + 1);
                setShowVoterRole(false);
              } else {
                // All players have voted, show results for manual confirmation
                console.log(
                  "All AI votes complete, showing results for confirmation"
                );
                setShowVotingResults(true);
              }
            }, 1000);
          } else {
            console.log("AI returned no target, moving to next voter");
            // Move to next voter if no target
            setTimeout(() => {
              if (currentVoterIndex < alivePlayers.length - 1) {
                setCurrentVoterIndex(currentVoterIndex + 1);
                setShowVoterRole(false);
              } else {
                setShowVotingResults(true);
              }
            }, 500);
          }
        } catch (error) {
          console.error("AI voting failed:", error);
          // Move to next voter even if AI fails
          setTimeout(() => {
            if (currentVoterIndex < alivePlayers.length - 1) {
              setCurrentVoterIndex(currentVoterIndex + 1);
              setShowVoterRole(false);
            } else {
              setShowVotingResults(true);
            }
          }, 500);
        } finally {
          setIsProcessingAi(false);
        }
      }
    };

    // Only process if current voter exists and hasn't voted
    if (
      currentVoter &&
      (!votes[currentVoter.id] || votes[currentVoter.id].length === 0) &&
      !isProcessingAi
    ) {
      processAiVote();
    }
  }, [
    currentVoter?.id,
    currentVoterIndex,
    votes,
    isProcessingAi,
    alivePlayers.length,
  ]);

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Voting Phase</h2>
      <p className="text-lg text-gray-300 mb-6">
        Each player can vote for multiple people. Players with majority votes (
        {majorityThreshold}+) go to jail.
      </p>

      <div className="mb-8">
        <div className="bg-gray-800 p-4 rounded-lg mb-6">
          <h3 className="text-xl font-bold mb-2">
            Voter {currentVoterIndex + 1} of {alivePlayers.length}
          </h3>
          <div className="text-sm text-gray-400">
            {alivePlayers.map((player, index) => (
              <span
                key={player.id}
                className={`inline-block mx-1 px-2 py-1 rounded ${
                  index === currentVoterIndex
                    ? "bg-blue-600 text-white"
                    : index < currentVoterIndex
                    ? "bg-green-600 text-white"
                    : "bg-gray-600 text-gray-300"
                }`}
              >
                {player.name}
              </span>
            ))}
          </div>
        </div>

        {!showVoterRole && (
          <div className="bg-gray-800 p-6 rounded-lg mb-6">
            <p className="text-yellow-300 mb-4">
              Pass the device to <strong>{currentVoter.name}</strong>
              {isProcessingAi && (
                <span className="ml-2 text-blue-400">
                  ({currentVoter.name} is voting...)
                </span>
              )}
            </p>
            {isProcessingAi && (
              <div className="flex items-center justify-center mb-4 text-blue-400">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400 mr-2"></div>
                AI is deciding who to vote for...
              </div>
            )}
            <button
              onClick={() => setShowVoterRole(true)}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded font-bold"
            >
              I am {currentVoter.name}
            </button>
          </div>
        )}

        {showVoterRole && (
          <div className="bg-gray-800 p-6 rounded-lg mb-6">
            <p className="text-green-300 mb-4">
              Welcome, <strong>{currentVoter.name}</strong>!
            </p>
            <p className="text-yellow-300 mb-6">
              Select all players you want to vote for (you can vote for multiple
              people).
            </p>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
              {alivePlayers
                .filter((p) => p.id !== currentVoter.id)
                .map((player) => (
                  <button
                    key={player.id}
                    onClick={() => handleVoteToggle(player.id)}
                    className={`p-3 rounded border-2 font-bold transition-colors ${
                      currentVoterVotes.includes(player.id)
                        ? "bg-red-600 border-red-400"
                        : "bg-gray-700 border-gray-500 hover:bg-gray-600"
                    }`}
                  >
                    {player.name}
                    <div className="text-xs mt-1">
                      Votes: {getVoteCount(player.id)}
                    </div>
                  </button>
                ))}
            </div>

            {currentVoterVotes.length > 0 && (
              <div className="mb-6">
                <p className="text-green-300">
                  Voting for:{" "}
                  <strong>
                    {currentVoterVotes
                      .map((id) => players.find((p) => p.id === id)?.name)
                      .join(", ")}
                  </strong>
                </p>
              </div>
            )}

            <div className="flex justify-center gap-4">
              <button
                onClick={previousVoter}
                disabled={currentVoterIndex === 0}
                className="px-4 py-2 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-800 disabled:cursor-not-allowed rounded"
              >
                Previous Voter
              </button>
              <button
                onClick={nextVoter}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 rounded font-bold"
              >
                {currentVoterIndex < alivePlayers.length - 1
                  ? "Next Voter"
                  : "Finish Voting"}
              </button>
            </div>
          </div>
        )}

        {showVotingResults && (
          <div className="bg-gray-800 p-6 rounded-lg mb-6 border-2 border-yellow-500">
            <h3 className="text-xl font-bold mb-4 text-yellow-400">
              🗳️ Voting Results - Ready for Processing
            </h3>
            <div className="mb-4">
              <p className="text-gray-300 mb-2">
                All players have voted. Here are the results:
              </p>
              {alivePlayers
                .map((player) => ({
                  ...player,
                  voteCount: getVoteCount(player.id),
                }))
                .sort((a, b) => b.voteCount - a.voteCount)
                .map((player) => (
                  <div
                    key={player.id}
                    className="flex justify-between items-center mb-2"
                  >
                    <span
                      className={
                        player.voteCount >= majorityThreshold
                          ? "text-red-400 font-bold"
                          : "text-gray-300"
                      }
                    >
                      {player.name}: {player.voteCount} votes
                      {player.voteCount >= majorityThreshold && " (ELIMINATED)"}
                    </span>
                  </div>
                ))}
            </div>
            <div className="flex justify-center gap-4">
              <button
                onClick={() => setShowVotingResults(false)}
                className="px-4 py-2 bg-gray-600 hover:bg-gray-700 rounded"
              >
                Back to Voting
              </button>
              <button
                onClick={() => {
                  processVoting();
                  setShowVotingResults(false);
                }}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded font-bold"
              >
                Process Voting Results
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-gray-800 p-4 rounded-lg">
        <h3 className="text-lg font-bold mb-4">Current Vote Tally</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {alivePlayers.map((player) => {
            const voteCount = getVoteCount(player.id);
            const hasVotes = voteCount > 0;
            const hasMajority = voteCount >= majorityThreshold;

            return (
              <div
                key={player.id}
                className={`p-3 rounded border-2 ${
                  hasMajority
                    ? "bg-red-800 border-red-600"
                    : hasVotes
                    ? "bg-yellow-800 border-yellow-600"
                    : "bg-gray-700 border-gray-500"
                }`}
              >
                <div className="font-bold">{player.name}</div>
                <div className="text-sm">
                  {voteCount} vote{voteCount !== 1 ? "s" : ""}
                  {hasMajority && " (JAIL)"}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default VotingPhase;
