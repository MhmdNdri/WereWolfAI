/**
 * AI Agent for Werewolf Game
 * Five-module architecture: Observer, Memory, Deduction Engine, Strategist, Communicator
 */

class AIAgent {
  constructor(playerId, aiType, apiKey, gameStore) {
    this.playerId = playerId;
    this.aiType = aiType; // 'grok' or 'openai'
    this.apiKey = apiKey;
    this.gameStore = gameStore;

    // Get player info
    this.player = gameStore.players.find(p => p.id === playerId);
    this.role = this.player.role;

    // Initialize modules
    this.observer = new Observer(this);
    this.memory = new Memory(this);
    this.deductionEngine = new DeductionEngine(this);
    this.strategist = new Strategist(this);
    this.communicator = new Communicator(this);

    // Belief state - suspicion levels (0-1) for each player being mafia
    this.beliefState = this.initializeBeliefState();
  }

  initializeBeliefState() {
    const players = this.gameStore.players;
    const beliefState = {};

    players.forEach(player => {
      if (player.id !== this.playerId && player.isAlive) {
        // Start with neutral suspicion (0.5)
        // Could be adjusted based on game theory
        beliefState[player.id] = 0.5;
      }
    });

    return beliefState;
  }

  // Main decision-making entry point
  async makeDecision(decisionType, context = {}) {
    try {
      // Update observations
      this.observer.observeGameState();

      // Update memory with new information
      this.memory.updateMemory(context);

      // Update beliefs based on new information
      this.deductionEngine.updateBeliefs();

      // Make strategic decision
      const decision = await this.strategist.makeDecision(decisionType, context);

      return decision;
    } catch (error) {
      console.error(`AI Agent ${this.playerId} decision error:`, error);
      return this.getFallbackDecision(decisionType);
    }
  }

  getFallbackDecision(decisionType) {
    // Fallback decisions when API fails
    const alivePlayers = this.gameStore.players.filter(p => p.isAlive && p.id !== this.playerId);

    switch (decisionType) {
      case 'vote':
        // Vote for random player
        return alivePlayers[Math.floor(Math.random() * alivePlayers.length)].id;

      case 'night_action':
        if (this.role === 'Doctor' || this.role === 'Detective') {
          return alivePlayers[Math.floor(Math.random() * alivePlayers.length)].id;
        }
        return null; // Mafia handled separately

      case 'discussion':
        return "I need more time to think about this.";

      default:
        return null;
    }
  }

  // Get summarized context for LLM
  getSummarizedContext() {
    const discussions = this.gameStore.discussions;
    const players = this.gameStore.players;
    const day = this.gameStore.day;
    const phase = this.gameStore.phase;

    // Summarize recent discussion (last 10 messages)
    const recentDiscussion = discussions.slice(-10).map(d => {
      const playerName = players.find(p => p.id === d.playerId)?.name || 'System';
      return `${playerName}: ${d.text}`;
    }).join('\n');

    // Get alive players
    const alivePlayers = players.filter(p => p.isAlive).map(p => p.name);

    return {
      day,
      phase,
      myRole: this.role,
      alivePlayers,
      recentDiscussion,
      beliefSummary: this.getBeliefSummary()
    };
  }

  getBeliefSummary() {
    const players = this.gameStore.players;
    const suspicions = Object.entries(this.beliefState)
      .map(([playerId, suspicion]) => {
        const playerName = players.find(p => p.id === parseInt(playerId))?.name;
        const level = suspicion > 0.7 ? 'high' : suspicion > 0.5 ? 'medium' : 'low';
        return `${playerName}: ${level} suspicion`;
      })
      .join(', ');

    return suspicions;
  }
}

/**
 * Observer Module - Monitors game state and events
 */
class Observer {
  constructor(agent) {
    this.agent = agent;
  }

  observeGameState() {
    // Monitor changes in game state, player deaths, votes, etc.
    // This would track what the agent "sees" happen in the game
  }

  observeDiscussion(message) {
    // Process new discussion messages
    this.agent.memory.addDiscussionMessage(message);
  }

  observeVote(voterId, targetId) {
    // Track voting patterns
    this.agent.memory.addVoteObservation(voterId, targetId);
  }

  observeDeath(playerId) {
    // Update beliefs when someone dies
    this.agent.deductionEngine.processDeath(playerId);
  }
}

/**
 * Memory Module - Stores and retrieves information
 */
class Memory {
  constructor(agent) {
    this.agent = agent;
    this.discussionHistory = [];
    this.votingHistory = [];
    this.nightActionHistory = [];
    this.keyEvents = [];
  }

  updateMemory(context) {
    // Update memory with new game context
    if (context.discussion) {
      this.discussionHistory.push(context.discussion);
    }
    if (context.vote) {
      this.votingHistory.push(context.vote);
    }
    if (context.nightAction) {
      this.nightActionHistory.push(context.nightAction);
    }
  }

  addDiscussionMessage(message) {
    this.discussionHistory.push({
      timestamp: Date.now(),
      ...message
    });
  }

  addVoteObservation(voterId, targetId) {
    this.votingHistory.push({
      day: this.agent.gameStore.day,
      voterId,
      targetId
    });
  }

  getRecentDiscussion(limit = 5) {
    return this.discussionHistory.slice(-limit);
  }

  getVotingPatterns() {
    // Analyze voting patterns to identify suspicious behavior
    const patterns = {};
    this.votingHistory.forEach(vote => {
      if (!patterns[vote.voterId]) {
        patterns[vote.voterId] = {};
      }
      patterns[vote.voterId][vote.targetId] = (patterns[vote.voterId][vote.targetId] || 0) + 1;
    });
    return patterns;
  }
}

/**
 * Deduction Engine - Updates probabilistic beliefs
 */
class DeductionEngine {
  constructor(agent) {
    this.agent = agent;
  }

  updateBeliefs() {
    // Update belief state based on new information
    this.updateFromVotingPatterns();
    this.updateFromDiscussion();
    this.normalizeBeliefs();
  }

  updateFromVotingPatterns() {
    const votingPatterns = this.agent.memory.getVotingPatterns();

    // Simple heuristic: players who vote together might be mafia
    // More sophisticated analysis would use Bayesian networks
    Object.keys(votingPatterns).forEach(voterId => {
      const targets = Object.keys(votingPatterns[voterId]);
      targets.forEach(targetId => {
        // If someone votes for someone who died and was mafia,
        // they might be town (but could be deceptive)
        // This is a simplified model
        if (this.wasPlayerMafia(targetId)) {
          this.agent.beliefState[voterId] *= 0.8; // Reduce suspicion
        }
      });
    });
  }

  updateFromDiscussion() {
    // Analyze discussion content for suspicious language patterns
    // This would require NLP analysis - simplified for now
    const recentDiscussion = this.agent.memory.getRecentDiscussion();

    recentDiscussion.forEach(message => {
      // Simple keyword analysis
      const suspiciousWords = ['trust', 'innocent', 'village', 'clear'];
      const defensiveWords = ['why', 'what', 'accusing', 'evidence'];

      const hasSuspiciousWords = suspiciousWords.some(word =>
        message.text.toLowerCase().includes(word)
      );

      if (hasSuspiciousWords && message.playerId !== this.agent.playerId) {
        // Slightly increase suspicion
        this.agent.beliefState[message.playerId] = Math.min(1.0,
          this.agent.beliefState[message.playerId] + 0.1);
      }
    });
  }

  processDeath(playerId) {
    // When someone dies, update beliefs based on their role
    const player = this.agent.gameStore.players.find(p => p.id === playerId);
    if (player && player.revealRole) {
      if (player.role === 'Mafia') {
        // Reduce suspicion of players who voted for this mafia
        const voters = this.agent.memory.votingHistory
          .filter(v => v.targetId === playerId)
          .map(v => v.voterId);

        voters.forEach(voterId => {
          this.agent.beliefState[voterId] *= 0.7;
        });
      }
    }
  }

  wasPlayerMafia(playerId) {
    const player = this.agent.gameStore.players.find(p => p.id === playerId);
    return player && player.revealRole && player.role === 'Mafia';
  }

  normalizeBeliefs() {
    // Ensure beliefs sum to reasonable values and stay within bounds
    Object.keys(this.agent.beliefState).forEach(playerId => {
      this.agent.beliefState[playerId] = Math.max(0, Math.min(1,
        this.agent.beliefState[playerId]));
    });
  }
}

/**
 * Strategist Module - Makes strategic decisions
 */
class Strategist {
  constructor(agent) {
    this.agent = agent;
  }

  async makeDecision(decisionType, context) {
    switch (decisionType) {
      case 'discussion':
        return await this.makeDiscussionDecision(context);

      case 'vote':
        return this.makeVotingDecision();

      case 'night_action':
        return this.makeNightActionDecision();

      default:
        return null;
    }
  }

  async makeDiscussionDecision(context) {
    const prompt = this.buildDiscussionPrompt(context);
    const response = await this.agent.communicator.generateResponse(prompt);
    return response;
  }

  makeVotingDecision() {
    // Vote for player with highest suspicion
    let maxSuspicion = 0;
    let targetId = null;

    Object.entries(this.agent.beliefState).forEach(([playerId, suspicion]) => {
      if (suspicion > maxSuspicion) {
        maxSuspicion = suspicion;
        targetId = parseInt(playerId);
      }
    });

    return targetId;
  }

  makeNightActionDecision() {
    if (this.agent.role === 'Doctor') {
      // Protect player with lowest suspicion (likely town)
      let minSuspicion = 1;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(([playerId, suspicion]) => {
        if (suspicion < minSuspicion) {
          minSuspicion = suspicion;
          targetId = parseInt(playerId);
        }
      });

      return targetId;
    }

    if (this.agent.role === 'Detective') {
      // Investigate player with highest suspicion
      let maxSuspicion = 0;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(([playerId, suspicion]) => {
        if (suspicion > maxSuspicion) {
          maxSuspicion = suspicion;
          targetId = parseInt(playerId);
        }
      });

      return targetId;
    }

    return null; // Mafia handled separately
  }

  buildDiscussionPrompt(context) {
    const gameContext = this.agent.getSummarizedContext();

    return `You are playing Werewolf (Mafia) game. Your role is ${gameContext.myRole}.
Current game state:
- Day: ${gameContext.day}
- Phase: ${gameContext.phase}
- Alive players: ${gameContext.alivePlayers.join(', ')}
- Your current suspicions: ${gameContext.beliefSummary}

Recent discussion:
${gameContext.recentDiscussion}

Based on your role and the current situation, what would you say in the discussion?
Keep your response under 200 characters and stay in character as a ${gameContext.myRole}.`;
  }
}

/**
 * Communicator Module - Direct API integration for natural language
 */
class Communicator {
  constructor(agent) {
    this.agent = agent;
  }

  async generateResponse(prompt) {
    try {
      return await this.callLLMAPI(prompt);
    } catch (error) {
      console.error('LLM API call failed:', error);
      return "I need more time to think about this situation.";
    }
  }

  async callLLMAPI(prompt) {
    let apiUrl, headers, body;

    if (this.agent.aiType === 'openai') {
      apiUrl = 'https://api.openai.com/v1/chat/completions';
      headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.agent.apiKey}`
      };
      body = {
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 150,
        temperature: 0.7
      };
    } else if (this.agent.aiType === 'grok') {
      // Using OpenAI-compatible format for Grok (adjust as needed)
      apiUrl = 'https://api.x.ai/v1/chat/completions';
      headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.agent.apiKey}`
      };
      body = {
        model: 'grok-beta',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 150,
        temperature: 0.7
      };
    } else {
      throw new Error(`Unsupported AI type: ${this.agent.aiType}`);
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(`API call failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content.trim();
  }
}

export { AIAgent };
