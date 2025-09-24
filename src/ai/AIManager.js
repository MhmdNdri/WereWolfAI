/**
 * AI Manager Service
 * Manages all AI agents and coordinates their interactions with the game
 */

import { AIAgent } from './AIAgent.js';

class AIManager {
  constructor(gameStore) {
    this.gameStore = gameStore;
    this.agents = new Map(); // playerId -> AIAgent
    this.decisionQueue = [];
    this.isProcessingDecision = false;
  }

  // Initialize AI agents when game starts
  initializeAgents() {
    const aiPlayers = this.gameStore.aiPlayers || [];

    aiPlayers.forEach(playerId => {
      const player = this.gameStore.players.find(p => p.id === playerId);
      if (player && player.isAi) {
        // Find the appropriate API key (for now, we'll need to store them)
        const apiKey = this.getApiKeyForType(player.aiType);

        if (apiKey) {
          const agent = new AIAgent(playerId, player.aiType, apiKey, this.gameStore);
          this.agents.set(playerId, agent);
        }
      }
    });
  }

  // Get API key for AI type from environment variables
  getApiKeyForType(aiType) {
    if (aiType === 'grok') {
      return process.env.REACT_APP_GROK_API_KEY || null;
    } else if (aiType === 'openai') {
      return process.env.REACT_APP_OPENAI_API_KEY || null;
    }
    return null;
  }

  // Check if a player is AI-controlled
  isPlayerAi(playerId) {
    return this.agents.has(playerId);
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
      type: 'discussion',
      currentSpeaker: playerId,
      gameState: this.getGameStateSummary()
    };

    const message = await this.requestDecision(playerId, 'discussion', context);
    return message;
  }

  // Handle voting for AI players
  async handleVoting(playerId) {
    const context = {
      type: 'vote',
      availableTargets: this.getAlivePlayersExcept(playerId)
    };

    const targetId = await this.requestDecision(playerId, 'vote', context);
    return targetId;
  }

  // Handle night actions for AI players
  async handleNightAction(playerId) {
    const player = this.gameStore.players.find(p => p.id === playerId);
    if (!player) return null;

    const context = {
      type: 'night_action',
      role: player.role,
      availableTargets: this.getAlivePlayersExcept(playerId)
    };

    const targetId = await this.requestDecision(playerId, 'night_action', context);
    return targetId;
  }

  // Handle mafia coordination (if multiple mafia are AI)
  async handleMafiaCoordination(mafiaPlayerIds) {
    const aiMafia = mafiaPlayerIds.filter(id => this.isPlayerAi(id));

    if (aiMafia.length <= 1) {
      // Single AI mafia or mixed - handle individually
      return null;
    }

    // Multiple AI mafia - they should coordinate
    // For now, have them discuss and agree on a target
    const coordinationContext = {
      type: 'mafia_coordination',
      mafiaMembers: aiMafia,
      gameState: this.getGameStateSummary()
    };

    // Have first AI mafia make the decision, others agree
    const leaderMafia = aiMafia[0];
    const targetId = await this.requestDecision(leaderMafia, 'mafia_coordination', coordinationContext);

    return targetId;
  }

  // Utility functions
  getAlivePlayersExcept(excludeId) {
    return this.gameStore.players
      .filter(p => p.isAlive && p.id !== excludeId)
      .map(p => p.id);
  }

  getGameStateSummary() {
    return {
      day: this.gameStore.day,
      phase: this.gameStore.phase,
      alivePlayers: this.gameStore.players.filter(p => p.isAlive).length,
      totalPlayers: this.gameStore.players.length,
      discussionsCount: this.gameStore.discussions.length
    };
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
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
    aiManagerInstance = new AIManager(gameStore);
  }
  return aiManagerInstance;
};

export const destroyAIManager = () => {
  if (aiManagerInstance) {
    aiManagerInstance.destroy();
    aiManagerInstance = null;
  }
};
