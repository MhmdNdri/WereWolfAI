import React, { useEffect, useState } from "react";
import { useGameStore, ROLES } from "../store/gameStore";
import Modal from "./Modal";
import { getAIManager } from "../ai/AIManager";

const NightPhase = () => {
  const [currentAction, setCurrentAction] = useState("mafia");
  const [showRole, setShowRole] = useState(false);
  const [investigationResult, setInvestigationResult] = useState(null);
  const [mafiaStage, setMafiaStage] = useState("team"); // "team" or "select"
  const [isProcessingAi, setIsProcessingAi] = useState(false);
  const [mafiaTargetSelected, setMafiaTargetSelected] = useState(false);

  const players = useGameStore((state) => state.players);
  const aiPlayers = useGameStore((state) => state.aiPlayers);
  const day = useGameStore((state) => state.day);
  const mafiaTarget = useGameStore((state) => state.mafiaTarget);
  const doctorTarget = useGameStore((state) => state.doctorTarget);
  const detectiveTarget = useGameStore((state) => state.detectiveTarget);
  const doctorPreviousTarget = useGameStore(
    (state) => state.doctorPreviousTarget
  );
  const nightResults = useGameStore((state) => state.nightResults);
  const setMafiaTarget = useGameStore((state) => state.setMafiaTarget);
  const setDoctorTarget = useGameStore((state) => state.setDoctorTarget);
  const setDetectiveTarget = useGameStore((state) => state.setDetectiveTarget);
  const processNightActions = useGameStore(
    (state) => state.processNightActions
  );
  const startDay = useGameStore((state) => state.startDay);

  const alivePlayers = players.filter((p) => p.isAlive);
  const mafiaPlayers = players.filter(
    (p) => p.role === ROLES.MAFIA && p.isAlive
  );
  const doctorPlayer = players.find(
    (p) => p.role === ROLES.DOCTOR && p.isAlive
  );
  const detectivePlayer = players.find(
    (p) => p.role === ROLES.DETECTIVE && p.isAlive
  );

  // Auto-handle AI night actions
  useEffect(() => {
    const processAiNightAction = async () => {
      if (isProcessingAi) return;

      const gameState = {
        players,
        aiPlayers,
        discussions: [],
        day,
        phase: "night",
      };
      const aiManager = getAIManager(gameState);

      console.log("Night AI Check:", {
        currentAction,
        mafiaStage,
        day,
        hasMafiaTarget: !!mafiaTarget,
        hasDoctorTarget: !!doctorTarget,
        hasDetectiveTarget: !!detectiveTarget,
      });

      // Handle mafia AI actions - trigger when entering select stage and haven't selected yet
      if (
        currentAction === "mafia" &&
        mafiaStage === "select" &&
        !mafiaTarget &&
        !mafiaTargetSelected &&
        !isProcessingAi
      ) {
        // ✅ FIX: Check both player.isAi property and aiManager
        console.log("🌙 Checking for AI Mafia:", {
          totalMafia: mafiaPlayers.length,
          mafiaPlayers: mafiaPlayers.map((p) => ({
            name: p.name,
            id: p.id,
            isAi: p.isAi,
          })),
        });

        const aiMafia = mafiaPlayers.filter(
          (player) => player.isAi && aiManager.isPlayerAi(player.id)
        );

        console.log("🌙 Filtered AI Mafia result:", {
          aiMafiaCount: aiMafia.length,
          aiMafiaNames: aiMafia.map((p) => p.name),
          allMafiaAreAi: aiMafia.length === mafiaPlayers.length,
        });

        // ✅ CRITICAL: Only auto-coordinate if ALL mafia are AI
        // If there's any human mafia, they need to see the screen and participate
        if (aiMafia.length > 0 && aiMafia.length === mafiaPlayers.length) {
          console.log(
            "✅ ALL mafia are AI - auto-coordinating target selection"
          );
          console.log(
            "🌙 AI Mafia players:",
            aiMafia.map((p) => p.name)
          );
          setIsProcessingAi(true);
          // Add delay to show the UI transition first
          setTimeout(async () => {
            try {
              const target = await aiManager.handleMafiaCoordination(
                mafiaPlayers.map((p) => p.id)
              );
              if (target) {
                console.log("AI mafia selected target:", target);
                setMafiaTarget(target);
                setMafiaTargetSelected(true);
                // Don't auto-advance - wait for manual confirmation
              } else {
                console.log("AI mafia coordination returned no target");
              }
            } catch (error) {
              console.error("AI mafia coordination failed:", error);
            } finally {
              setIsProcessingAi(false);
            }
          }, 1000); // Delay to show AI thinking
          return; // Exit early since we're handling this asynchronously
        } else if (aiMafia.length > 0 && aiMafia.length < mafiaPlayers.length) {
          console.log(
            "⚠️ Mixed human/AI mafia detected - waiting for manual selection"
          );
        } else {
          console.log("👤 All mafia are human - waiting for manual selection");
        }
      }

      // Handle doctor AI action
      else if (
        currentAction === "doctor" &&
        !doctorTarget &&
        doctorPlayer &&
        doctorPlayer.isAi &&
        aiManager.isPlayerAi(doctorPlayer.id)
      ) {
        console.log("💊 Processing AI doctor action for:", doctorPlayer.name);
        setIsProcessingAi(true);
        try {
          const target = await aiManager.handleNightAction(doctorPlayer.id);
          if (target) {
            setDoctorTarget(target);
            // Auto-advance to detective or end night
            setTimeout(() => {
              if (detectivePlayer) {
                setCurrentAction("detective");
              } else {
                processNightActions();
                // ✅ Check if game ended before starting day
                const { winner } = useGameStore.getState();
                if (!winner) {
                  startDay();
                }
              }
            }, 1000);
          }
        } catch (error) {
          console.error("AI doctor action failed:", error);
        } finally {
          setIsProcessingAi(false);
        }
      }

      // Handle detective AI action
      else if (
        currentAction === "detective" &&
        !detectiveTarget &&
        detectivePlayer &&
        detectivePlayer.isAi &&
        aiManager.isPlayerAi(detectivePlayer.id)
      ) {
        console.log(
          "🔍 Processing AI detective action for:",
          detectivePlayer.name
        );
        setIsProcessingAi(true);
        try {
          const target = await aiManager.handleNightAction(detectivePlayer.id);
          if (target) {
            setDetectiveTarget(target);
            // Show investigation result and end night
            const targetPlayer = players.find((p) => p.id === target);
            if (targetPlayer) {
              setInvestigationResult({
                playerName: targetPlayer.name,
                role: targetPlayer.role,
                isMafia: targetPlayer.role === ROLES.MAFIA,
              });
            }
            // Auto-advance to end night
            setTimeout(() => {
              processNightActions();
              // ✅ Check if game ended before starting day
              const { winner } = useGameStore.getState();
              if (!winner) {
                startDay();
              }
            }, 2000);
          }
        } catch (error) {
          console.error("AI detective action failed:", error);
        } finally {
          setIsProcessingAi(false);
        }
      }
    };

    // Only trigger if we have AI players and we're in an action that needs AI input
    const needsAiAction =
      (currentAction === "mafia" && mafiaStage === "select" && !mafiaTarget) ||
      (currentAction === "doctor" && !doctorTarget) ||
      (currentAction === "detective" && !detectiveTarget);

    if (aiPlayers.length > 0 && needsAiAction && !isProcessingAi) {
      processAiNightAction();
    }
  }, [
    currentAction,
    mafiaStage,
    mafiaTarget,
    mafiaTargetSelected,
    doctorTarget,
    detectiveTarget,
    aiPlayers,
    day,
    isProcessingAi,
    mafiaPlayers,
  ]);

  const getCurrentActionPlayers = () => {
    switch (currentAction) {
      case "mafia":
        if (mafiaStage === "team") {
          // Show all mafia players for team reveal
          return mafiaPlayers;
        } else {
          // Return only one random mafia player for target selection
          return mafiaPlayers.length > 0
            ? [mafiaPlayers[Math.floor(Math.random() * mafiaPlayers.length)]]
            : [];
        }
      case "doctor":
        return doctorPlayer ? [doctorPlayer] : [];
      case "detective":
        return detectivePlayer ? [detectivePlayer] : [];
      default:
        return [];
    }
  };

  const getValidTargets = () => {
    switch (currentAction) {
      case "mafia":
        return alivePlayers.filter((p) => p.role !== ROLES.MAFIA);
      case "doctor":
        return alivePlayers.filter(
          (p) => p.id !== doctorPreviousTarget && !p.hasBeenSaved
        );
      case "detective":
        return alivePlayers.filter((p) => p.role !== ROLES.DETECTIVE);
      default:
        return [];
    }
  };

  const handleTargetSelect = (targetId) => {
    switch (currentAction) {
      case "mafia":
        if (mafiaStage === "team") {
          // On first night, skip target selection and go directly to next day
          if (day === 1) {
            processNightActions();
            // ✅ Check if game ended before starting day
            const { winner } = useGameStore.getState();
            if (!winner) {
              startDay();
            }
            return;
          }
          // Team reveal stage - clicking advances to selection
          setMafiaStage("select");
        } else {
          // Target selection stage
          setMafiaTarget(targetId);
          setMafiaTargetSelected(true);
        }
        break;
      case "doctor":
        setDoctorTarget(targetId);
        break;
      case "detective":
        setDetectiveTarget(targetId);
        // Show immediate investigation result
        const targetPlayer = players.find((p) => p.id === targetId);
        if (targetPlayer) {
          setInvestigationResult({
            playerName: targetPlayer.name,
            role: targetPlayer.role,
            isMafia: targetPlayer.role === ROLES.MAFIA,
          });
        }
        break;
      default:
        // No action needed for unknown action types
        break;
    }
  };

  const getCurrentTarget = () => {
    switch (currentAction) {
      case "mafia":
        return mafiaTarget;
      case "doctor":
        return doctorTarget;
      case "detective":
        return detectiveTarget;
      default:
        return null;
    }
  };

  const nextAction = async () => {
    const gameState = {
      players,
      aiPlayers,
      discussions: [],
      day,
      phase: "night",
    };
    const aiManager = getAIManager(gameState);

    if (currentAction === "mafia") {
      if (mafiaStage === "team") {
        // On first night, skip target selection and go directly to next day
        if (day === 1) {
          processNightActions();
          // ✅ Check if game ended before starting day
          const { winner } = useGameStore.getState();
          if (!winner) {
            startDay();
          }
          return;
        }
        // Advance to selection stage
        setMafiaStage("select");
        return;
      } else if (mafiaStage === "select") {
        // Handle AI mafia coordination
        console.log("🔘 Continue button clicked in mafia select stage");
        console.log("🌙 Current state:", {
          mafiaTarget,
          mafiaTargetSelected,
          totalMafia: mafiaPlayers.length,
        });

        // ✅ FIX: Check both player.isAi property and aiManager
        const aiMafia = mafiaPlayers.filter(
          (player) => player.isAi && aiManager.isPlayerAi(player.id)
        );

        console.log("🌙 AI Mafia check in nextAction:", {
          aiMafiaCount: aiMafia.length,
          aiMafiaNames: aiMafia.map((p) => p.name),
          allMafiaAreAi: aiMafia.length === mafiaPlayers.length,
        });

        if (aiMafia.length > 0 && aiMafia.length === mafiaPlayers.length) {
          // All mafia are AI - coordinate automatically
          console.log("✅ All mafia are AI, coordinating...");
          try {
            const mafiaTarget = await aiManager.handleMafiaCoordination(
              mafiaPlayers.map((p) => p.id)
            );
            if (mafiaTarget) {
              console.log("✅ AI selected target:", mafiaTarget);
              setMafiaTarget(mafiaTarget);
            } else {
              console.log("⚠️ AI coordination returned no target");
            }
          } catch (error) {
            console.error("❌ AI mafia coordination failed:", error);
          }
        } else if (aiMafia.length > 0 && aiMafia.length < mafiaPlayers.length) {
          console.log("⚠️ Mixed human/AI mafia - manual selection required");
        } else {
          console.log("👤 All mafia are human - manual selection required");
        }

        // Mafia selection complete, move to next role
        if (doctorPlayer) {
          setCurrentAction("doctor");
        } else if (detectivePlayer) {
          setCurrentAction("detective");
        } else {
          // All actions complete, process night
          processNightActions();
          // ✅ Check if game ended before starting day
          const { winner } = useGameStore.getState();
          if (!winner) {
            startDay();
          }
        }
      }
    } else if (currentAction === "doctor") {
      // Handle AI doctor action
      // ✅ FIX: Check both player.isAi property and aiManager
      if (
        doctorPlayer &&
        doctorPlayer.isAi &&
        aiManager.isPlayerAi(doctorPlayer.id)
      ) {
        try {
          const doctorTarget = await aiManager.handleNightAction(
            doctorPlayer.id
          );
          if (doctorTarget) {
            setDoctorTarget(doctorTarget);
          }
        } catch (error) {
          console.error("AI doctor action failed:", error);
        }
      }

      if (detectivePlayer) {
        setCurrentAction("detective");
      } else {
        // All actions complete, process night
        processNightActions();
        // ✅ Check if game ended before starting day
        const { winner } = useGameStore.getState();
        if (!winner) {
          startDay();
        }
      }
    } else if (currentAction === "detective") {
      // Handle AI detective action
      // ✅ FIX: Check both player.isAi property and aiManager
      if (
        detectivePlayer &&
        detectivePlayer.isAi &&
        aiManager.isPlayerAi(detectivePlayer.id)
      ) {
        try {
          const detectiveTarget = await aiManager.handleNightAction(
            detectivePlayer.id
          );
          if (detectiveTarget) {
            setDetectiveTarget(detectiveTarget);
          }
        } catch (error) {
          console.error("AI detective action failed:", error);
        }
      }

      // All actions complete, process night
      processNightActions();
      // ✅ Check if game ended before starting day
      const { winner } = useGameStore.getState();
      if (!winner) {
        startDay();
      }
    }
    setShowRole(false);
  };

  const previousAction = () => {
    if (currentAction === "detective" && doctorPlayer) {
      setCurrentAction("doctor");
    } else if (
      (currentAction === "doctor" || currentAction === "detective") &&
      mafiaPlayers.length > 0
    ) {
      setCurrentAction("mafia");
      setMafiaStage("team"); // Reset to team stage when going back to mafia
    }
    setShowRole(false);
  };

  const getActionTitle = () => {
    switch (currentAction) {
      case "mafia":
        return mafiaStage === "team"
          ? "Mafia Team Reveal"
          : "Mafia Target Selection";
      case "doctor":
        return "Doctor Action";
      case "detective":
        return "Detective Action";
      default:
        return "Night Action";
    }
  };

  const getActionDescription = () => {
    switch (currentAction) {
      case "mafia":
        return mafiaStage === "team"
          ? "See your mafia teammates and discuss your target"
          : "Choose a player to eliminate";
      case "doctor":
        return "Choose a player to save (cannot save same person twice in a row, and each player can only be saved once ever)";
      case "detective":
        return "Choose a player to investigate";
      default:
        return "";
    }
  };

  const currentPlayers = getCurrentActionPlayers();
  const validTargets = getValidTargets();
  const currentTarget = getCurrentTarget();

  // Reset mafia stage when mafia action starts
  useEffect(() => {
    if (currentAction === "mafia") {
      setMafiaStage("team");
    }
  }, [currentAction]);

  if (currentPlayers.length === 0) {
    // No player with this role, skip to next action
    nextAction();
    return null;
  }

  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold mb-6">Night {day}</h2>

      <div className="mb-8">
        <h3 className="text-2xl font-bold mb-4 text-purple-400">
          {getActionTitle()}
        </h3>
        <p className="text-lg text-gray-300 mb-4">{getActionDescription()}</p>

        {!showRole && (
          <div className="bg-gray-800 p-6 rounded-lg mb-6">
            <p className="text-yellow-300 mb-4">
              {currentAction === "mafia"
                ? mafiaStage === "team"
                  ? "Pass the device to the Mafia team"
                  : `Pass the device to ${currentPlayers[0]?.name}`
                : `Pass the device to the ${currentAction} player`}
            </p>
            <button
              onClick={() => setShowRole(true)}
              className="px-6 py-3 bg-purple-600 hover:bg-purple-700 rounded font-bold"
            >
              {currentAction === "mafia"
                ? mafiaStage === "team"
                  ? "We are the Mafia"
                  : `I am ${currentPlayers[0]?.name}`
                : `I am the ${
                    currentAction.charAt(0).toUpperCase() +
                    currentAction.slice(1)
                  }`}
            </button>
          </div>
        )}

        {showRole && (
          <div className="bg-gray-800 p-6 rounded-lg mb-6">
            {currentAction === "mafia" ? (
              <div>
                {mafiaStage === "team" ? (
                  <div>
                    <p className="text-green-300 mb-4">Mafia Team Reveal!</p>
                    <div className="mb-6">
                      <p className="text-yellow-300 mb-3">
                        Your mafia teammates are:
                      </p>
                      <div className="flex flex-wrap gap-3 justify-center">
                        {mafiaPlayers.map((player) => (
                          <div
                            key={player.id}
                            className="px-4 py-2 bg-red-700 rounded-lg text-white font-bold text-center"
                          >
                            {player.name}
                          </div>
                        ))}
                      </div>
                    </div>
                    <p className="text-yellow-300 mb-6">
                      {day === 1
                        ? "Pass the device to discuss your strategy. This is the first night, so no actions will be taken yet."
                        : 'Pass the device to discuss your target. When ready, click "Continue to Select Target".'}
                    </p>
                    <div className="flex justify-center">
                      <button
                        onClick={() => handleTargetSelect(null)}
                        className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded font-bold"
                      >
                        {day === 1
                          ? "Continue to Day"
                          : "Continue to Select Target"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-green-300 mb-4">
                      Mafia Target Selection
                    </p>
                    <div className="mb-4">
                      <p className="text-yellow-300 mb-2">Your team members:</p>
                      <div className="flex flex-wrap gap-2 justify-center">
                        {mafiaPlayers.map((player) => (
                          <span
                            key={player.id}
                            className="px-3 py-1 bg-red-700 rounded-full text-white font-bold"
                          >
                            {player.name}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-yellow-300 mb-4">
                      {currentPlayers[0]?.name} will now select the target
                    </p>
                    {isProcessingAi && (
                      <div className="flex items-center justify-center mb-4 text-blue-400">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400 mr-2"></div>
                        {currentPlayers[0]?.name} is selecting target...
                      </div>
                    )}
                    {mafiaTarget && (
                      <div className="bg-red-900 border border-red-600 rounded p-3 mb-4">
                        <p className="text-red-300 font-bold">
                          Target Selected:{" "}
                          {players.find((p) => p.id === mafiaTarget)?.name}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <p className="text-green-300 mb-4">
                  Welcome, <strong>{currentPlayers[0].name}</strong>!
                </p>
                <p className="text-yellow-300 mb-6">
                  You are the <strong>{currentPlayers[0].role}</strong>
                </p>
              </div>
            )}

            {currentAction === "doctor" && doctorPreviousTarget && (
              <p className="text-orange-300 mb-4">
                You cannot save{" "}
                {players.find((p) => p.id === doctorPreviousTarget)?.name}{" "}
                tonight (saved last night)
              </p>
            )}

            {/* Only show target selection when not in mafia team reveal stage */}
            {!(currentAction === "mafia" && mafiaStage === "team") && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
                  {validTargets.map((player) => (
                    <button
                      key={player.id}
                      onClick={() => handleTargetSelect(player.id)}
                      className={`p-3 rounded border-2 font-bold transition-colors ${
                        currentTarget === player.id
                          ? "bg-red-600 border-red-400"
                          : "bg-gray-700 border-gray-500 hover:bg-gray-600"
                      }`}
                    >
                      {player.name}
                    </button>
                  ))}
                </div>

                {currentTarget !== null && (
                  <div className="mb-6">
                    <p className="text-green-300">
                      Selected:{" "}
                      <strong>
                        {players.find((p) => p.id === currentTarget)?.name}
                      </strong>
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="flex justify-center gap-4 mt-6">
              <button
                onClick={previousAction}
                className="px-4 py-2 bg-gray-600 hover:bg-gray-700 rounded"
              >
                Previous
              </button>
              <button
                onClick={nextAction}
                disabled={
                  currentAction === "mafia" && mafiaStage === "team"
                    ? true
                    : currentTarget === null
                }
                className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold"
              >
                Confirm Action
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Investigation Result Modal */}
      <Modal
        isOpen={investigationResult !== null}
        onClose={() => setInvestigationResult(null)}
        title="🕵️ Investigation Result"
        type="investigation"
      >
        {investigationResult && (
          <div className="text-center">
            <p className="text-lg mb-4">
              You investigated:{" "}
              <strong>{investigationResult.playerName}</strong>
            </p>
            <div className="text-2xl font-bold mb-4">
              {investigationResult.isMafia ? (
                <span className="text-red-400">🐺 This player IS Mafia!</span>
              ) : (
                <span className="text-green-400">
                  👤 This player is NOT Mafia
                </span>
              )}
            </div>
            <p className="text-sm text-gray-300">
              Their actual role:{" "}
              <span className="font-bold">{investigationResult.role}</span>
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default NightPhase;
