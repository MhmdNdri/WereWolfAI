import React, { useEffect, useMemo, useState, useRef } from "react";
import { useGameStore } from "../store/gameStore";
import Modal from "./Modal";
import DiscussionPanel from "./DiscussionPanel";
import { getAIManager } from "../ai/AIManager";

const DayPhase = () => {
  const [nightResultsModal, setNightResultsModal] = useState(null);
  const [alertModal, setAlertModal] = useState(null);
  const [isProcessingAi, setIsProcessingAi] = useState(false);

  const day = useGameStore((state) => state.day);
  const players = useGameStore((state) => state.players);
  const nightResults = useGameStore((state) => state.nightResults);
  const startVoting = useGameStore((state) => state.startVoting);
  const startNight = useGameStore((state) => state.startNight);
  const clearRoleRevealFlags = useGameStore(
    (state) => state.clearRoleRevealFlags
  );
  const discussions = useGameStore((state) => state.discussions);
  const addDiscussion = useGameStore((state) => state.addDiscussion);
  const aiPlayers = useGameStore((state) => state.aiPlayers);

  const alivePlayers = players.filter((p) => p.isAlive);
  const deadPlayers = players.filter((p) => !p.isAlive);

  const [currentSpeakerIndex, setCurrentSpeakerIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [spokenIds, setSpokenIds] = useState(new Set());
  const [processedSpeakers, setProcessedSpeakers] = useState(new Set());

  // ✅ CRITICAL: Ref to prevent double-processing in React Strict Mode
  // React Strict Mode intentionally double-renders in dev to catch bugs
  // This ref persists across renders and prevents duplicate API calls
  const processingRef = useRef(false);

  const currentSpeaker = alivePlayers[currentSpeakerIndex];
  const hasEveryoneSpoken = alivePlayers.every((p) => spokenIds.has(p.id));

  // Initialize spokenIds from existing discussions
  useEffect(() => {
    const existingSpokenIds = new Set(
      discussions
        .filter((d) => d.day === day && d.phase === "day")
        .map((d) => d.playerId)
    );
    setSpokenIds(existingSpokenIds);

    // ✅ CRITICAL FIX: Reset processedSpeakers when day changes to prevent duplicate AI turns
    // processedSpeakers tracks who we've checked (AI vs human), but gets out of sync
    // when discussions change. We need to reset it when day changes.
    setProcessedSpeakers(new Set());
  }, [day]); // ✅ Changed from [discussions, day] to just [day]

  // Ensure we always point at the next player who hasn't spoken yet
  useEffect(() => {
    const firstPendingIndex = alivePlayers.findIndex(
      (p) => !spokenIds.has(p.id)
    );
    setCurrentSpeakerIndex(firstPendingIndex === -1 ? 0 : firstPendingIndex);
  }, [alivePlayers.length, spokenIds]);

  // Auto-handle AI turns
  useEffect(() => {
    // ✅ CRITICAL: Check ref FIRST to prevent React Strict Mode double-processing
    if (processingRef.current) {
      return;
    }

    // ✅ ALL checks BEFORE creating the async function
    if (
      !currentSpeaker ||
      processedSpeakers.has(currentSpeaker.id) ||
      spokenIds.has(currentSpeaker.id) ||
      isProcessingAi
    ) {
      return;
    }

    // ✅ Set ref to prevent duplicate processing from React Strict Mode
    processingRef.current = true;

    const processAiTurn = async () => {
      const gameState = {
        players,
        aiPlayers,
        discussions: discussions || [],
        day,
        phase: "day",
      };
      const aiManager = getAIManager(gameState);

      // ✅ FIX: Check the player object's isAi property directly
      // instead of relying on aiManager which might have stale data
      if (currentSpeaker.isAi && aiManager.isPlayerAi(currentSpeaker.id)) {
        setIsProcessingAi(true);

        // Mark as processed immediately to prevent re-runs
        setProcessedSpeakers((prev) => new Set([...prev, currentSpeaker.id]));

        try {
          const aiMessage = await aiManager.handleDiscussionTurn(
            currentSpeaker.id
          );

          if (aiMessage) {
            // Submit AI message automatically
            addDiscussion({
              day,
              phase: "day",
              jailRound: null,
              playerId: currentSpeaker.id,
              text: aiMessage,
            });
          }

          // Mark as spoken - the useEffect will automatically move to next speaker
          setSpokenIds((prev) => new Set([...prev, currentSpeaker.id]));
        } catch (error) {
          console.error("AI discussion turn failed:", error);
          // Mark as spoken even if failed - the useEffect will automatically move to next speaker
          setSpokenIds((prev) => new Set([...prev, currentSpeaker.id]));
        } finally {
          setIsProcessingAi(false);
          // ✅ Reset ref when AI processing is complete
          processingRef.current = false;
        }
      } else {
        // Human player - mark as processed (but NOT spoken yet - they need to submit first)
        setProcessedSpeakers((prev) => new Set([...prev, currentSpeaker.id]));
        // ✅ Reset ref for human players too
        processingRef.current = false;
        // DO NOT mark as spoken here - that happens in handleSubmitMessage
      }
    };

    // ✅ Call processAiTurn (checks already passed above)
    processAiTurn();

    // ❌ NO CLEANUP FUNCTION!
    // Cleanup runs BEFORE async completes in React Strict Mode
    // The ref gets reset in the finally/else blocks of processAiTurn
  }, [currentSpeakerIndex]); // ✅ CRITICAL: ONLY currentSpeakerIndex - prevents re-render loops!

  const handleStartNextPhase = () => {
    if (!hasEveryoneSpoken) {
      setAlertModal({
        title: "Discussion Incomplete",
        message:
          "All living players must submit their message before proceeding.",
        type: "warning",
      });
      return;
    }

    // On day 1, skip voting and go directly to night
    if (day === 1) {
      startNight();
    } else {
      if (alivePlayers.length <= 2) {
        setAlertModal({
          title: "Cannot Start Voting",
          message: "Not enough players left to vote!",
          type: "warning",
        });
        return;
      }
      startVoting();
    }
  };

  const handleSubmitMessage = () => {
    const trimmed = message.trim();
    if (!currentSpeaker || trimmed.length === 0) return;
    if (trimmed.length > 500) return;
    if (spokenIds.has(currentSpeaker.id)) return;

    addDiscussion({
      day,
      phase: "day",
      jailRound: null,
      playerId: currentSpeaker.id,
      text: trimmed,
    });
    setMessage("");

    // Mark as spoken - the useEffect will automatically move to next speaker
    setSpokenIds((prev) => new Set([...prev, currentSpeaker.id]));
  };

  const showNightResults = () => {
    let content = [];

    if (nightResults.killed !== null) {
      const killedPlayer = players.find((p) => p.id === nightResults.killed);
      if (nightResults.saved) {
        content.push(
          <p key="saved" className="text-green-400 text-lg mb-2">
            ⚕️ {killedPlayer.name} was attacked but saved!
          </p>
        );
      } else {
        content.push(
          <p key="killed" className="text-red-400 text-lg mb-2">
            💀 {killedPlayer.name} was eliminated during the night.
          </p>
        );
      }
    }

    if (content.length === 0) {
      content.push(
        <p key="nothing" className="text-gray-400 text-lg">
          🌙 Nothing happened during the night.
        </p>
      );
    }

    setNightResultsModal({
      title: `🌙 Night ${day - 1} Events`,
      content: content,
      onClose: () => {
        clearRoleRevealFlags();
        setNightResultsModal(null);
      },
    });
  };

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Day {day}</h2>

      {day > 1 && (
        <button
          onClick={showNightResults}
          className="mb-6 px-6 py-3 bg-yellow-600 hover:bg-yellow-700 rounded font-bold"
        >
          Show Night Results
        </button>
      )}

      <div className="lg:flex lg:items-start lg:gap-4">
        <DiscussionPanel visiblePhases={["day", "jail"]} />

        <div className="w-full lg:w-2/3">
          <div className="mb-8">
            <h3 className="text-xl font-bold mb-4 text-green-400">
              Living Players ({alivePlayers.length})
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
              {alivePlayers.map((player) => (
                <div
                  key={player.id}
                  className={`p-3 rounded border-2 ${
                    spokenIds.has(player.id)
                      ? "bg-green-900 border-green-700"
                      : "bg-green-800 border-green-600"
                  }`}
                >
                  <div className="font-bold">{player.name}</div>
                  <div className="text-sm text-green-200">
                    {spokenIds.has(player.id) ? "Spoken" : "Alive"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-800 p-6 rounded-lg mb-8 text-left">
            <h3 className="text-xl font-bold mb-4">Discussion Time</h3>
            <p className="text-gray-300 mb-4">
              Each living player should submit one message. Messages appear in
              the log immediately.
            </p>

            {currentSpeaker && !hasEveryoneSpoken ? (
              <div className="bg-gray-700 rounded p-4 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm text-gray-300">
                    Speaker{" "}
                    {alivePlayers.findIndex((p) => p.id === currentSpeaker.id) +
                      1}{" "}
                    of {alivePlayers.length}
                  </div>
                  <div className="text-sm text-gray-400">
                    Max 500 characters
                  </div>
                </div>
                <div className="text-yellow-300 mb-3">
                  Pass the device to <strong>{currentSpeaker.name}</strong>
                  {isProcessingAi && (
                    <span className="ml-2 text-blue-400">
                      ({currentSpeaker?.name} is thinking...)
                    </span>
                  )}
                </div>
                <textarea
                  value={
                    isProcessingAi
                      ? `${currentSpeaker?.name} is thinking...`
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
                    onClick={handleSubmitMessage}
                    disabled={
                      isProcessingAi ||
                      message.trim().length === 0 ||
                      message.trim().length > 500
                    }
                    className="px-6 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold"
                  >
                    {isProcessingAi ? "AI Thinking..." : "Submit"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-gray-700 rounded p-4 mb-4 text-green-300">
                All players have submitted their messages.
              </div>
            )}
          </div>
        </div>
      </div>

      {deadPlayers.length > 0 && (
        <div className="mb-8">
          <h3 className="text-xl font-bold mb-4 text-red-400">
            Dead Players ({deadPlayers.length})
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {deadPlayers.map((player) => (
              <div
                key={player.id}
                className="p-3 bg-red-900 rounded border-2 border-red-700 opacity-75"
              >
                <div className="font-bold line-through">{player.name}</div>
                <div className="text-sm text-red-300">Dead</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-gray-800 p-6 rounded-lg mb-8">
        <h3 className="text-xl font-bold mb-4">Discussion Time</h3>
        <p className="text-gray-300 mb-4">
          Players can now discuss and share information. When ready, proceed to
          voting to eliminate suspected Mafia members.
        </p>
        <p className="text-sm text-gray-400">
          Remember: You need a majority vote to send someone to jail, then all
          living players vote to eliminate one of the jailed players.
        </p>
      </div>

      <button
        onClick={handleStartNextPhase}
        disabled={!hasEveryoneSpoken}
        className="px-8 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded text-xl font-bold"
      >
        {day === 1 ? "Go to Night" : "Start Voting Phase"}
      </button>

      {/* Night Results Modal */}
      {nightResultsModal && (
        <Modal
          isOpen={true}
          onClose={nightResultsModal.onClose}
          title={nightResultsModal.title}
          type="info"
        >
          <div>{nightResultsModal.content}</div>
        </Modal>
      )}

      {/* Alert Modal */}
      {alertModal && (
        <Modal
          isOpen={true}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          type={alertModal.type}
        >
          <p className="text-lg">{alertModal.message}</p>
        </Modal>
      )}
    </div>
  );
};

export default DayPhase;
