import { create } from "zustand";
import { getAIManager } from "../ai/AIManager.js";

const ROLES = {
  MAFIA: "Mafia",
  CITIZEN: "Citizen",
  DOCTOR: "Doctor",
  DETECTIVE: "Detective",
};

const PHASES = {
  SETUP: "setup",
  DAY: "day",
  NIGHT: "night",
  VOTING: "voting",
  JAIL: "jail",
  GAME_OVER: "game_over",
};

const calculateMafiaCount = (playerCount) => {
  if (playerCount === 4) return 1;
  if (playerCount === 5) return 1; // Special case: only 1 mafia for 5 players
  const sqrt = Math.sqrt(playerCount);
  // Threshold 2.7: More conservative mafia count (7 players = 2 mafia, not 3)
  return sqrt <= 2.7 ? Math.floor(sqrt) : Math.ceil(sqrt);
};

const assignRoles = (players) => {
  const playerCount = players.length;
  const mafiaCount = calculateMafiaCount(playerCount);

  // Create role array
  const roles = [];

  // Add mafia
  for (let i = 0; i < mafiaCount; i++) {
    roles.push(ROLES.MAFIA);
  }

  // Add special roles (1 doctor, 1 detective for games with 6+ players)
  if (playerCount >= 6) {
    roles.push(ROLES.DOCTOR);
    roles.push(ROLES.DETECTIVE);
  }

  // Fill remaining with citizens
  while (roles.length < playerCount) {
    roles.push(ROLES.CITIZEN);
  }

  // Shuffle roles
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }

  // Assign roles to players
  return players.map((player, index) => ({
    ...player,
    role: roles[index],
    isAlive: true,
    hasBeenSaved: false, // Track if player has ever been saved by doctor
    revealRole: false, // Role revealed after elimination
  }));
};

export const useGameStore = create((set, get) => ({
  // Game state
  phase: PHASES.SETUP,
  day: 0,
  players: [],
  currentPlayerIndex: 0,
  // Discussion state
  discussions: [], // { id, day, phase: 'day'|'jail', jailRound, playerId, text, timestamp }
  jailRound: 0,

  // AI Agents state
  aiAgents: [], // { id, aiType: 'grok'|'openai', apiKey, isActive }
  aiPlayers: [], // Player IDs that are AI-controlled

  // Night actions
  mafiaTarget: null,
  doctorTarget: null,
  detectiveTarget: null,
  doctorPreviousTarget: null, // Track previous night's save

  // Day/voting state
  votes: {}, // playerId -> [votedForIds]
  jailedPlayers: [],
  jailVotes: {}, // playerId -> votedForId

  // Game results
  nightResults: {
    killed: null,
    saved: false,
    investigated: null,
    investigationResult: null,
  },

  // Elimination announcements
  eliminationAnnouncement: null, // { playerId, day, by: 'jail'|'night' }
  jailResultAnnouncement: null, // { eliminated: boolean, playerId?, day, jailRound }

  winner: null,

  // Actions
  setPlayers: (playerData) => {
    // playerData can be array of strings (human names) or objects with {name, isAi, aiType}
    const players = playerData.map((data, index) => {
      const name = typeof data === "string" ? data.trim() : data.name.trim();
      const isAi = typeof data === "object" ? data.isAi : false;
      const aiType = typeof data === "object" ? data.aiType : null;

      return {
        id: index,
        name,
        isAlive: true,
        hasBeenSaved: false,
        revealRole: false,
        isAi,
        aiType,
      };
    });

    // Track which players are AI-controlled
    const aiPlayerIds = players
      .map((player, index) => (player.isAi ? index : null))
      .filter((id) => id !== null);

    const playersWithRoles = assignRoles(players);

    set({
      players: playersWithRoles,
      aiPlayers: aiPlayerIds,
      phase: PHASES.DAY,
      day: 1,
      currentPlayerIndex: 0,
    });

    // Initialize AI agents synchronously if any were added
    if (aiPlayerIds.length > 0) {
      const aiManager = getAIManager(get());
      aiManager.initializeAgents();
    }
  },

  // AI Agent Management
  addAiAgent: (aiType, apiKey) => {
    const newAgent = {
      id: Date.now(),
      aiType, // 'grok' or 'openai'
      apiKey,
      isActive: true,
    };
    set((state) => ({
      aiAgents: [...state.aiAgents, newAgent],
    }));
    return newAgent.id;
  },

  removeAiAgent: (agentId) => {
    set((state) => ({
      aiAgents: state.aiAgents.filter((agent) => agent.id !== agentId),
    }));
  },

  isPlayerAi: (playerId) => {
    const { aiPlayers } = get();
    return aiPlayers.includes(playerId);
  },

  getAiAgentForPlayer: (playerId) => {
    const { aiPlayers, aiAgents } = get();
    if (!aiPlayers.includes(playerId)) return null;

    // Find the agent assigned to this player (we'll assign agents to players)
    // For now, return the first active agent of the appropriate type
    const player = get().players.find((p) => p.id === playerId);
    if (!player) return null;

    return aiAgents.find((agent) => agent.isActive) || null;
  },

  // Phase transitions
  startNight: () => {
    set({
      phase: PHASES.NIGHT,
      currentPlayerIndex: 0,
      mafiaTarget: null,
      doctorTarget: null,
      detectiveTarget: null,
    });
  },

  startDay: () => {
    const { day } = get();
    set({
      phase: PHASES.DAY,
      day: day + 1,
      votes: {},
      jailedPlayers: [],
      jailVotes: {},
      jailRound: 0,
    });
  },

  startVoting: () => {
    set({
      phase: PHASES.VOTING,
      currentPlayerIndex: 0,
    });
  },

  startJail: (jailedPlayers) => {
    const { jailRound } = get();
    set({
      phase: PHASES.JAIL,
      jailedPlayers,
      currentPlayerIndex: 0,
      jailVotes: {},
      jailRound: jailRound + 1 || 1,
    });
  },

  // Night actions
  setMafiaTarget: (targetId) => {
    set({ mafiaTarget: targetId });
  },

  setDoctorTarget: (targetId) => {
    set({ doctorTarget: targetId });
  },

  setDetectiveTarget: (targetId) => {
    set({ detectiveTarget: targetId });
  },

  // Process night actions
  processNightActions: () => {
    const { players, mafiaTarget, doctorTarget, detectiveTarget } = get();

    let killed = null;
    let saved = false;
    let investigated = null;
    let investigationResult = null;

    // Process mafia kill
    if (mafiaTarget !== null) {
      // Check if doctor saved the target
      if (doctorTarget === mafiaTarget) {
        saved = true;
        // Mark player as having been saved
        const updatedPlayers = players.map((p) =>
          p.id === mafiaTarget ? { ...p, hasBeenSaved: true } : p
        );
        set({ players: updatedPlayers });
      } else {
        killed = mafiaTarget;
        // Kill the player
        const updatedPlayers = players.map((p) =>
          p.id === mafiaTarget ? { ...p, isAlive: false } : p
        );
        set({ players: updatedPlayers });
      }
    }

    // Process detective investigation
    if (detectiveTarget !== null) {
      investigated = detectiveTarget;
      const targetPlayer = players.find((p) => p.id === detectiveTarget);
      investigationResult = targetPlayer?.role === ROLES.MAFIA;
    }

    // Update doctor's previous target
    set({
      doctorPreviousTarget: doctorTarget,
      nightResults: {
        killed,
        saved,
        investigated,
        investigationResult,
      },
    });

    // Check win conditions
    get().checkWinCondition();
  },

  // Voting
  addVote: (voterId, targetId) => {
    const { votes } = get();
    const currentVotes = votes[voterId] || [];

    if (currentVotes.includes(targetId)) {
      // Remove vote
      const newVotes = currentVotes.filter((id) => id !== targetId);
      set({
        votes: {
          ...votes,
          [voterId]: newVotes,
        },
      });
    } else {
      // Add vote
      const newVotes = [...currentVotes, targetId];
      set({
        votes: {
          ...votes,
          [voterId]: newVotes,
        },
      });
    }
  },

  // Process voting results
  processVoting: () => {
    const { players, votes } = get();
    const alivePlayers = players.filter((p) => p.isAlive);
    const majorityThreshold = Math.ceil(alivePlayers.length / 2);

    // Count votes for each player
    const voteCount = {};
    Object.values(votes).forEach((playerVotes) => {
      playerVotes.forEach((targetId) => {
        voteCount[targetId] = (voteCount[targetId] || 0) + 1;
      });
    });

    // Find players with majority votes
    const jailedPlayers = Object.keys(voteCount)
      .filter((playerId) => voteCount[playerId] >= majorityThreshold)
      .map((id) => parseInt(id));

    if (jailedPlayers.length > 0) {
      get().startJail(jailedPlayers);
    } else {
      // No one jailed, go to night
      get().startNight();
    }
  },

  // Jail voting
  addJailVote: (voterId, targetId) => {
    const { jailVotes } = get();
    const currentVote = jailVotes[voterId];

    if (currentVote === targetId) {
      // Remove vote if clicking the same target
      const { [voterId]: removed, ...newJailVotes } = jailVotes;
      set({
        jailVotes: newJailVotes,
      });
    } else {
      // Set new vote
      set({
        jailVotes: {
          ...jailVotes,
          [voterId]: targetId,
        },
      });
    }
  },

  // Process jail voting
  processJailVoting: () => {
    const { players, jailedPlayers, jailVotes } = get();

    // Count jail votes
    const voteCount = {};
    Object.values(jailVotes).forEach((targetId) => {
      if (targetId !== null) {
        voteCount[targetId] = (voteCount[targetId] || 0) + 1;
      }
    });

    // Find player with most votes
    let maxVotes = 0;
    let eliminatedCandidates = [];

    jailedPlayers.forEach((playerId) => {
      const votes = voteCount[playerId] || 0;
      if (votes > maxVotes) {
        maxVotes = votes;
        eliminatedCandidates = [playerId];
      } else if (votes === maxVotes) {
        eliminatedCandidates.push(playerId);
      }
    });

    // ✅ Calculate majority threshold (need more than half of alive players)
    const alivePlayers = players.filter((p) => p.isAlive);
    const majorityThreshold = Math.ceil(alivePlayers.length / 2);

    // Check if someone was eliminated
    const { day, jailRound } = get();

    // ✅ Require majority votes to eliminate (not just most votes)
    if (
      eliminatedCandidates.length === 0 ||
      maxVotes === 0 ||
      maxVotes < majorityThreshold
    ) {
      // No one was eliminated (no votes, or not enough votes for majority)
      set({
        jailResultAnnouncement: {
          eliminated: false,
          day,
          jailRound,
        },
      });
    } else {
      // ✅ Has majority votes - eliminate someone
      // Handle ties with random selection
      const eliminatedPlayerId =
        eliminatedCandidates[
          Math.floor(Math.random() * eliminatedCandidates.length)
        ];

      // Eliminate player without revealing role
      const updatedPlayers = players.map((p) =>
        p.id === eliminatedPlayerId ? { ...p, isAlive: false } : p
      );

      // Add elimination to discussion logs
      get().addDiscussion({
        day,
        phase: "day",
        jailRound,
        playerId: -1, // System message
        text: `${
          players.find((p) => p.id === eliminatedPlayerId)?.name ||
          "Unknown player"
        } was eliminated by majority vote.`,
      });

      set({
        players: updatedPlayers,
        eliminationAnnouncement: {
          playerId: eliminatedPlayerId,
          day,
          by: "jail",
        },
        jailResultAnnouncement: {
          eliminated: true,
          playerId: eliminatedPlayerId,
          day,
          jailRound,
        },
      });
    }

    // Check win conditions
    get().checkWinCondition();

    // Note: Transition to night will happen after user acknowledges the jail result modal
  },

  // Win condition checking
  checkWinCondition: () => {
    const { players } = get();
    const alivePlayers = players.filter((p) => p.isAlive);
    const aliveMafia = alivePlayers.filter((p) => p.role === ROLES.MAFIA);
    const aliveCitizens = alivePlayers.filter((p) => p.role !== ROLES.MAFIA);

    if (aliveMafia.length === 0) {
      set({ winner: "Citizens", phase: PHASES.GAME_OVER });
    } else if (aliveMafia.length >= aliveCitizens.length) {
      set({ winner: "Mafia", phase: PHASES.GAME_OVER });
    }
  },

  // Navigation
  nextPlayer: () => {
    const { currentPlayerIndex, players } = get();
    const alivePlayers = players.filter((p) => p.isAlive);
    const nextIndex = (currentPlayerIndex + 1) % alivePlayers.length;
    set({ currentPlayerIndex: nextIndex });
  },

  // Clear role reveal flags
  clearRoleRevealFlags: () => {
    const { players } = get();
    set({
      players: players.map((p) => ({ ...p, revealRole: false })),
    });
  },

  // Clear elimination announcement
  clearEliminationAnnouncement: () => {
    set({ eliminationAnnouncement: null });
  },

  // Clear jail result announcement and transition to night if game continues
  clearJailResultAnnouncement: () => {
    const { winner } = get();
    set({ jailResultAnnouncement: null });
    // Transition to night after user acknowledges jail results
    if (winner === null) {
      get().startNight();
    }
  },

  // Reset game
  resetGame: () => {
    set({
      phase: PHASES.SETUP,
      day: 0,
      players: [],
      currentPlayerIndex: 0,
      mafiaTarget: null,
      doctorTarget: null,
      detectiveTarget: null,
      doctorPreviousTarget: null,
      votes: {},
      jailedPlayers: [],
      jailVotes: {},
      discussions: [],
      jailRound: 0,
      nightResults: {
        killed: null,
        saved: false,
        investigated: null,
        investigationResult: null,
      },
      eliminationAnnouncement: null,
      jailResultAnnouncement: null,
      winner: null,
      aiAgents: [],
      aiPlayers: [],
    });
  },

  // Helper functions
  getAlivePlayers: () => {
    const { players } = get();
    return players.filter((p) => p.isAlive);
  },

  getCurrentPlayer: () => {
    const { players, currentPlayerIndex } = get();
    const alivePlayers = players.filter((p) => p.isAlive);
    return alivePlayers[currentPlayerIndex];
  },

  getPlayersByRole: (role) => {
    const { players } = get();
    return players.filter((p) => p.role === role && p.isAlive);
  },

  // Discussion actions
  addDiscussion: ({ day, phase, jailRound = null, playerId, text }) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const timestamp = new Date().toISOString();
    const { discussions } = get();
    set({
      discussions: [
        ...discussions,
        {
          id,
          day,
          phase,
          jailRound,
          playerId,
          text: String(text).slice(0, 500),
          timestamp,
        },
      ],
    });
  },
}));

export { ROLES, PHASES };
