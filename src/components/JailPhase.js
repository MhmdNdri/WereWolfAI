import React, { useEffect, useMemo, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { getAIManager } from "../ai/AIManager";
import DiscussionPanel from "./DiscussionPanel";
import Modal from "./Modal";

const JailPhase = () => {
  const [currentVoterIndex, setCurrentVoterIndex] = useState(0);
  const [showVoterRole, setShowVoterRole] = useState(false);
  const [jailResultModal, setJailResultModal] = useState(null);
  const [isProcessingAi, setIsProcessingAi] = useState(false);

  const players = useGameStore((state) => state.players);
  const aiPlayers = useGameStore((state) => state.aiPlayers);
  const jailedPlayers = useGameStore((state) => state.jailedPlayers);
  const jailVotes = useGameStore((state) => state.jailVotes);
  const addJailVote = useGameStore((state) => state.addJailVote);
  const processJailVoting = useGameStore((state) => state.processJailVoting);
  const day = useGameStore((state) => state.day);
  const jailRound = useGameStore((state) => state.jailRound);
  const discussions = useGameStore((state) => state.discussions);
  const addDiscussion = useGameStore((state) => state.addDiscussion);
  const jailResultAnnouncement = useGameStore(
    (state) => state.jailResultAnnouncement
  );
  const clearJailResultAnnouncement = useGameStore(
    (state) => state.clearJailResultAnnouncement
  );

  const alivePlayers = players.filter((p) => p.isAlive);
  const jailedPlayerObjects = jailedPlayers.map((id) =>
    players.find((p) => p.id === id)
  );
  // Only players not in jail can vote
  const eligibleVoters = alivePlayers.filter(
    (p) => !jailedPlayers.includes(p.id)
  );
  const currentVoter = eligibleVoters[currentVoterIndex];
  const currentVoterVote = jailVotes[currentVoter?.id];

  const handleVoteSelect = (targetId) => {
    addJailVote(currentVoter.id, targetId);
  };

  const nextVoter = () => {
    if (currentVoterIndex < eligibleVoters.length - 1) {
      setCurrentVoterIndex(currentVoterIndex + 1);
      setShowVoterRole(false);
    } else {
      // All players have voted, process results
      processJailVoting();
    }
  };

  const previousVoter = () => {
    if (currentVoterIndex > 0) {
      setCurrentVoterIndex(currentVoterIndex - 1);
      setShowVoterRole(false);
    }
  };

  const getVoteCount = (playerId) => {
    return Object.values(jailVotes).filter((vote) => vote === playerId).length;
  };

  // Discussion stage for jailed players
  const spokenJailIds = useMemo(
    () =>
      new Set(
        discussions
          .filter(
            (d) =>
              d.day === day && d.phase === "jail" && d.jailRound === jailRound
          )
          .map((d) => d.playerId)
      ),
    [discussions, day, jailRound]
  );

  const [stage, setStage] = useState("discussion"); // 'discussion' | 'voting'
  const [currentSpeakerIndex, setCurrentSpeakerIndex] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Reset to discussion when component mounts
    setStage("discussion");
    setMessage("");
  }, []);

  useEffect(() => {
    // Ensure we always point to next jailed player who hasn't spoken
    const firstPendingIndex = jailedPlayerObjects.findIndex(
      (p) => p && !spokenJailIds.has(p.id)
    );
    setCurrentSpeakerIndex(firstPendingIndex === -1 ? 0 : firstPendingIndex);
  }, [jailedPlayerObjects.length, spokenJailIds]);

  const currentSpeaker = jailedPlayerObjects[currentSpeakerIndex];
  const haveAllJailedSpoken = jailedPlayerObjects.every(
    (p) => p && spokenJailIds.has(p.id)
  );

  useEffect(() => {
    if (stage === "discussion" && haveAllJailedSpoken) {
      setStage("voting");
    }
  }, [stage, haveAllJailedSpoken]);

  // Auto-handle AI jail discussion
  useEffect(() => {
    if (
      stage !== "discussion" ||
      !currentSpeaker ||
      spokenJailIds.has(currentSpeaker.id) ||
      isProcessingAi
    ) {
      return;
    }

    const gameState = {
      players,
      aiPlayers,
      discussions: discussions || [],
      day,
      phase: "jail",
    };
    const aiManager = getAIManager(gameState);

    console.log("🚔 Jail Discussion Turn Check:", {
      playerName: currentSpeaker.name,
      playerId: currentSpeaker.id,
      playerIsAiProperty: currentSpeaker.isAi,
      aiManagerSaysIsAi: aiManager.isPlayerAi(currentSpeaker.id),
    });

    // ✅ FIX: Check player object's isAi property directly
    if (currentSpeaker.isAi && aiManager.isPlayerAi(currentSpeaker.id)) {
      console.log(`Processing AI jail discussion for ${currentSpeaker.name}`);
      setIsProcessingAi(true);

      // Mark as spoken immediately to prevent double calls
      spokenJailIds.add(currentSpeaker.id);

      aiManager
        .handleDiscussionTurn(currentSpeaker.id)
        .then((aiMessage) => {
          console.log("AI jail message received:", aiMessage);

          if (aiMessage) {
            addDiscussion({
              day,
              phase: "jail",
              jailRound,
              playerId: currentSpeaker.id,
              text: aiMessage,
            });
          }

          // Move to next jailed speaker
          const nextIndex = jailedPlayerObjects.findIndex(
            (p) => !spokenJailIds.has(p.id) && p.id !== currentSpeaker.id
          );
          if (nextIndex !== -1) {
            setCurrentSpeakerIndex(nextIndex);
          }

          setIsProcessingAi(false);
        })
        .catch((error) => {
          console.error("AI jail discussion failed:", error);
          // Move to next speaker even if failed
          const nextIndex = jailedPlayerObjects.findIndex(
            (p) => !spokenJailIds.has(p.id) && p.id !== currentSpeaker.id
          );
          if (nextIndex !== -1) {
            setCurrentSpeakerIndex(nextIndex);
          }
          setIsProcessingAi(false);
        });
    } else {
      // Human player - just mark as spoken
      spokenJailIds.add(currentSpeaker.id);
    }
  }, [stage, currentSpeaker?.id, isProcessingAi]);

  // Auto-handle AI jail voting
  useEffect(() => {
    if (
      stage !== "voting" ||
      !currentVoter ||
      jailVotes[currentVoter.id] !== undefined ||
      isProcessingAi
    ) {
      return;
    }

    const gameState = {
      players,
      aiPlayers,
      discussions: [],
      day: 0,
      phase: "jail_voting",
    };
    const aiManager = getAIManager(gameState);

    console.log("🗳️ Jail Vote Turn Check:", {
      playerName: currentVoter.name,
      playerId: currentVoter.id,
      playerIsAiProperty: currentVoter.isAi,
      aiManagerSaysIsAi: aiManager.isPlayerAi(currentVoter.id),
    });

    // ✅ FIX: Check player object's isAi property directly
    if (currentVoter.isAi && aiManager.isPlayerAi(currentVoter.id)) {
      console.log(`Processing AI jail vote for ${currentVoter.name}`);
      setIsProcessingAi(true);

      aiManager
        .handleVoting(currentVoter.id)
        .then((targetIds) => {
          console.log(`${currentVoter.name} AI jail vote result:`, targetIds);
          if (targetIds && targetIds.length > 0) {
            // For jail voting, only vote for one target (the one to eliminate)
            handleVoteSelect(targetIds[0]);
            console.log(
              `${currentVoter.name} voted to eliminate player ${targetIds[0]}`
            );
          }

          // Move to next voter
          setTimeout(() => {
            nextVoter();
          }, 1000);
          setIsProcessingAi(false);
        })
        .catch((error) => {
          console.error("AI jail voting failed:", error);
          // Move to next voter even if failed
          setTimeout(() => {
            nextVoter();
          }, 500);
          setIsProcessingAi(false);
        });
    }
  }, [stage, currentVoter?.id, jailVotes, isProcessingAi]);

  // Show jail result modal when there's an announcement
  useEffect(() => {
    if (jailResultAnnouncement) {
      if (jailResultAnnouncement.eliminated) {
        const eliminatedPlayer = players.find(
          (p) => p.id === jailResultAnnouncement.playerId
        );
        setJailResultModal({
          title: "Jail Voting Results",
          message: `${
            eliminatedPlayer?.name || "Unknown player"
          } has been eliminated and removed from the game.`,
          onClose: () => {
            clearJailResultAnnouncement();
            setJailResultModal(null);
          },
        });
      } else {
        setJailResultModal({
          title: "Jail Voting Results",
          message:
            "No one was eliminated from jail. The voting was inconclusive.",
          onClose: () => {
            clearJailResultAnnouncement();
            setJailResultModal(null);
          },
        });
      }
    }
  }, [jailResultAnnouncement, players, clearJailResultAnnouncement]);

  const handleSubmitJailMessage = () => {
    const trimmed = message.trim();
    if (!currentSpeaker || trimmed.length === 0) return;
    if (trimmed.length > 500) return;
    if (spokenJailIds.has(currentSpeaker.id)) return;

    addDiscussion({
      day,
      phase: "jail",
      jailRound,
      playerId: currentSpeaker.id,
      text: trimmed,
    });
    setMessage("");

    const nextIndex = jailedPlayerObjects.findIndex(
      (p) => p && !spokenJailIds.has(p.id) && p.id !== currentSpeaker.id
    );
    if (nextIndex !== -1) {
      setCurrentSpeakerIndex(nextIndex);
    }
  };

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Jail Phase</h2>
      <div className="lg:flex lg:items-start lg:gap-4">
        <DiscussionPanel visiblePhases={["day", "jail"]} />
        <div className="w-full lg:w-2/3">
          <p className="text-lg text-gray-300 mb-6">
            The following players are in jail. First, jailed players each submit
            one message. Then all living players vote to eliminate one of them.
          </p>

          <div className="bg-red-900 p-6 rounded-lg mb-8">
            <h3 className="text-xl font-bold mb-4 text-red-300">
              Jailed Players
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {jailedPlayerObjects.map((player) => (
                <div
                  key={player.id}
                  className={`p-3 rounded border-2 ${
                    spokenJailIds.has(player.id)
                      ? "bg-red-950 border-red-700"
                      : "bg-red-800 border-red-600"
                  }`}
                >
                  <div className="font-bold">{player.name}</div>
                  <div className="text-sm text-red-200">
                    {spokenJailIds.has(player.id) ? "Spoken" : "In Jail"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {stage === "discussion" && (
            <div className="bg-gray-800 p-6 rounded-lg mb-8 text-left">
              <h3 className="text-xl font-bold mb-4">Jail Discussion</h3>
              {currentSpeaker && !haveAllJailedSpoken ? (
                <div className="bg-gray-700 rounded p-4 mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm text-gray-300">
                      Speaker{" "}
                      {jailedPlayerObjects.findIndex(
                        (p) => p && p.id === currentSpeaker.id
                      ) + 1}{" "}
                      of {jailedPlayerObjects.length}
                    </div>
                    <div className="text-sm text-gray-400">
                      Max 500 characters
                    </div>
                  </div>
                  <div className="text-yellow-300 mb-3">
                    Pass the device to <strong>{currentSpeaker.name}</strong>
                    {isProcessingAi && (
                      <span className="ml-2 text-blue-400">
                        ({currentSpeaker.name} is thinking...)
                      </span>
                    )}
                  </div>
                  <textarea
                    value={
                      isProcessingAi
                        ? `${currentSpeaker.name} is thinking...`
                        : message
                    }
                    onChange={(e) => setMessage(e.target.value.slice(0, 500))}
                    disabled={isProcessingAi}
                    rows={4}
                    className={`w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded focus:outline-none focus:border-red-500 text-white ${
                      isProcessingAi ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                    placeholder={`Write your message, ${currentSpeaker.name}...`}
                  />
                  <div className="flex justify-end mt-3">
                    {isProcessingAi && (
                      <div className="flex items-center mr-4 text-blue-400">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400 mr-2"></div>
                        AI is thinking...
                      </div>
                    )}
                    <button
                      onClick={handleSubmitJailMessage}
                      disabled={
                        message.trim().length === 0 ||
                        message.trim().length > 500
                      }
                      className="px-6 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold"
                    >
                      Submit
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-gray-700 rounded p-4 mb-4 text-green-300">
                  All jailed players have submitted their messages.
                </div>
              )}
            </div>
          )}

          {stage === "voting" && (
            <div className="mb-8">
              <div className="bg-gray-800 p-4 rounded-lg mb-6">
                <h3 className="text-xl font-bold mb-2">
                  Voter {currentVoterIndex + 1} of {eligibleVoters.length}
                </h3>
                <div className="text-sm text-gray-400">
                  {eligibleVoters.map((player, index) => (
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
                      AI is deciding who to eliminate...
                    </div>
                  )}
                  <button
                    onClick={() => setShowVoterRole(true)}
                    disabled={isProcessingAi}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold"
                  >
                    {isProcessingAi
                      ? "AI Voting..."
                      : `I am ${currentVoter.name}`}
                  </button>
                </div>
              )}

              {showVoterRole && (
                <div className="bg-gray-800 p-6 rounded-lg mb-6">
                  <p className="text-green-300 mb-4">
                    Welcome, <strong>{currentVoter.name}</strong>!
                  </p>
                  <p className="text-yellow-300 mb-6">
                    Vote to eliminate ONE of the jailed players.
                  </p>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
                    {jailedPlayerObjects.map((player) => (
                      <button
                        key={player.id}
                        onClick={() => handleVoteSelect(player.id)}
                        className={`p-3 rounded border-2 font-bold transition-colors ${
                          currentVoterVote === player.id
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

                  {currentVoterVote !== null && (
                    <div className="mb-6">
                      <p className="text-green-300">
                        Voting to eliminate:{" "}
                        <strong>
                          {players.find((p) => p.id === currentVoterVote)?.name}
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
                      disabled={currentVoterVote === null}
                      className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold"
                    >
                      {currentVoterIndex < eligibleVoters.length - 1
                        ? "Next Voter"
                        : "Finish Jail Voting"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {stage === "voting" && (
            <div className="bg-gray-800 p-4 rounded-lg">
              <h3 className="text-lg font-bold mb-4">
                Current Jail Vote Tally
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {jailedPlayerObjects.map((player) => {
                  const voteCount = getVoteCount(player.id);
                  const hasVotes = voteCount > 0;

                  return (
                    <div
                      key={player.id}
                      className={`p-3 rounded border-2 ${
                        hasVotes
                          ? "bg-red-800 border-red-600"
                          : "bg-gray-700 border-gray-500"
                      }`}
                    >
                      <div className="font-bold">{player.name}</div>
                      <div className="text-sm">
                        {voteCount} vote{voteCount !== 1 ? "s" : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-sm text-gray-400 mt-4">
                In case of a tie, one player will be eliminated randomly.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Jail Result Modal */}
      {jailResultModal && (
        <Modal
          isOpen={true}
          onClose={jailResultModal.onClose}
          title={jailResultModal.title}
          type="info"
        >
          <p className="text-lg">{jailResultModal.message}</p>
        </Modal>
      )}
    </div>
  );
};

export default JailPhase;
