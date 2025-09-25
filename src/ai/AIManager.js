/**
 * AI Manager Service
 * Manages all AI agents and coordinates their interactions with the game
 */

import { AIAgent } from "./AIAgent.js";

class AIManager {
  constructor(gameStore) {
    this.id = Math.random().toString(36).substr(2, 9); // Unique ID for debugging
    console.log(`Creating AIManager instance ${this.id}`);
    this.gameStore = gameStore;
    this.agents = new Map(); // playerId -> AIAgent
    this.decisionQueue = [];
    this.isProcessingDecision = false;
  }

  // Initialize AI agents when game starts
  initializeAgents() {
    const aiPlayers = this.gameStore.aiPlayers || [];
    console.log(
      "Initializing AI agents for players:",
      aiPlayers,
      "in AIManager",
      this.id
    );
    console.log("Full gameStore:", this.gameStore);

    aiPlayers.forEach((playerId) => {
      const player = this.gameStore.players.find((p) => p.id === playerId);
      console.log("Checking player:", playerId, player);
      if (player && player.isAi) {
        // Find the appropriate API key (for now, we'll need to store them)
        const apiKey = this.getApiKeyForType(player.aiType);
        console.log(
          "API key for",
          player.aiType,
          ":",
          apiKey ? "found" : "not found"
        );

        if (apiKey) {
          const agent = new AIAgent(
            playerId,
            player.aiType,
            apiKey,
            this.gameStore
          );
          this.agents.set(playerId, agent);
          console.log("Created AI agent for player:", playerId);
        } else {
          console.log(
            "No API key found for player:",
            playerId,
            "type:",
            player.aiType
          );
        }
      } else {
        console.log("Player not found or not AI:", playerId);
      }
    });

    console.log("Total AI agents created:", this.agents.size);
  }

  // Get API key for AI type from environment variables
  getApiKeyForType(aiType) {
    if (aiType === "grok") {
      return process.env.REACT_APP_GROK_API_KEY || null;
    } else if (aiType === "openai") {
      return process.env.REACT_APP_OPENAI_API_KEY || null;
    }
    return null;
  }

  // Check if a player is AI-controlled
  isPlayerAi(playerId) {
    const result = this.agents.has(playerId);
    console.log(
      `Checking if player ${playerId} is AI:`,
      result,
      "agents keys:",
      Array.from(this.agents.keys())
    );
    return result;
  }

  // Get AI agent for player
  getAgent(playerId) {
    return this.agents.get(playerId) || null;
  }

  // Handle AI decision requests
  async requestDecision(playerId, decisionType, context = {}) {
    const agent = this.getAgent(playerId);
    if (!agent) {
      console.warn(`No AI agent found for player ${playerId}`);
      return null;
    }

    try {
      // Add small delay to simulate thinking
      await this.delay(1000);

      const decision = await agent.makeDecision(decisionType, context);
      return decision;
    } catch (error) {
      console.error(`AI decision failed for player ${playerId}:`, error);
      return agent.getFallbackDecision(decisionType);
    }
  }

  // Handle discussion turns for AI players
  async handleDiscussionTurn(playerId) {
    const context = {
      type: "discussion",
      currentSpeaker: playerId,
      gameState: this.getGameStateSummary(),
    };

    const message = await this.requestDecision(playerId, "discussion", context);
    return message;
  }

  // Handle voting for AI players
  async handleVoting(playerId) {
    const context = {
      type: "vote",
      availableTargets: this.getAlivePlayersExcept(playerId),
    };

    const targetIds = await this.requestDecision(playerId, "vote", context);
    return targetIds;
  }

  // Handle night actions for AI players
  async handleNightAction(playerId) {
    const player = this.gameStore.players.find((p) => p.id === playerId);
    if (!player) return null;

    const context = {
      type: "night_action",
      role: player.role,
      availableTargets: this.getAlivePlayersExcept(playerId),
    };

    const targetId = await this.requestDecision(
      playerId,
      "night_action",
      context
    );
    return targetId;
  }

  // Handle mafia coordination (if multiple mafia are AI)
  async handleMafiaCoordination(mafiaPlayerIds) {
    const aiMafia = mafiaPlayerIds.filter((id) => this.isPlayerAi(id));

    if (aiMafia.length === 0) {
      return null;
    }

    if (aiMafia.length === 1) {
      // Single AI mafia - let them make the decision
      return await this.handleNightAction(aiMafia[0]);
    }

    // Multiple AI mafia - enhanced coordination
    // Each AI mafia suggests a target based on their beliefs
    const suggestions = [];
    for (const mafiaId of aiMafia) {
      try {
        const suggestion = await this.handleNightAction(mafiaId);
        if (suggestion) {
          suggestions.push({ mafiaId, targetId: suggestion });
        }
      } catch (error) {
        console.error(`AI mafia ${mafiaId} suggestion failed:`, error);
      }
    }

    if (suggestions.length === 0) {
      return null;
    }

    // Find the most agreed-upon target
    const targetCounts = {};
    suggestions.forEach(({ targetId }) => {
      targetCounts[targetId] = (targetCounts[targetId] || 0) + 1;
    });

    // Choose target with most votes, or first suggestion if tie
    let bestTarget = null;
    let maxVotes = 0;
    for (const [targetId, votes] of Object.entries(targetCounts)) {
      if (votes > maxVotes) {
        maxVotes = votes;
        bestTarget = parseInt(targetId);
      }
    }

    return bestTarget;
  }

  // Utility functions
  getAlivePlayersExcept(excludeId) {
    return this.gameStore.players
      .filter((p) => p.isAlive && p.id !== excludeId)
      .map((p) => p.id);
  }

  getGameStateSummary() {
    return {
      day: this.gameStore.day,
      phase: this.gameStore.phase,
      alivePlayers: this.gameStore.players.filter((p) => p.isAlive).length,
      totalPlayers: this.gameStore.players.length,
      discussionsCount: this.gameStore.discussions.length,
    };
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Cleanup when game ends
  destroy() {
    this.agents.clear();
    this.decisionQueue = [];
  }
}

// Singleton instance
let aiManagerInstance = null;

export const getAIManager = (gameStore) => {
  if (!aiManagerInstance) {
    console.log("Creating new AIManager instance");
    aiManagerInstance = new AIManager(gameStore);
  } else {
    // Update gameStore reference for existing instance and all agents
    console.log(
      `Updating existing AIManager instance ${aiManagerInstance.id}, current agents:`,
      aiManagerInstance.agents.size
    );
    aiManagerInstance.gameStore = gameStore;
    // Update gameStore reference in all agents
    aiManagerInstance.agents.forEach((agent) => {
      agent.gameStore = gameStore;
    });
  }
  console.log(`Returning AIManager instance ${aiManagerInstance.id}`);
  return aiManagerInstance;
};

export const destroyAIManager = () => {
  if (aiManagerInstance) {
    aiManagerInstance.destroy();
    aiManagerInstance = null;
  }
};
