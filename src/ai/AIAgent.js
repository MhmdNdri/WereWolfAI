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
    this.player = gameStore.players.find((p) => p.id === playerId);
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

    players.forEach((player) => {
      if (player.id !== this.playerId && player.isAlive) {
        // Start with neutral suspicion (0.5)
        // Could be adjusted based on game theory
        beliefState[player.id] = 0.5;
      }
    });

    return beliefState;
  }

  // Update belief state to remove dead players and adjust suspicions
  updateBeliefState() {
    const currentAlivePlayers = this.gameStore.players.filter(
      (p) => p.isAlive && p.id !== this.playerId
    );
    const currentAliveIds = currentAlivePlayers.map((p) => p.id);

    // Remove dead players from belief state
    Object.keys(this.beliefState).forEach((playerId) => {
      if (!currentAliveIds.includes(parseInt(playerId))) {
        delete this.beliefState[playerId];
      }
    });

    // Add any new alive players (though this shouldn't happen mid-game)
    currentAliveIds.forEach((playerId) => {
      if (!(playerId in this.beliefState)) {
        this.beliefState[playerId] = 0.5; // Neutral suspicion for new players
      }
    });
  }

  // Main decision-making entry point
  async makeDecision(decisionType, context = {}) {
    try {
      // Update belief state to reflect current alive players
      this.updateBeliefState();

      // Update observations
      this.observer.observeGameState();

      // Update memory with new information
      this.memory.updateMemory(context);

      // Update beliefs based on new information
      this.deductionEngine.updateBeliefs();

      // Make strategic decision
      const decision = await this.strategist.makeDecision(
        decisionType,
        context
      );

      return decision;
    } catch (error) {
      console.error(`AI Agent ${this.playerId} decision error:`, error);
      return this.getFallbackDecision(decisionType);
    }
  }

  getFallbackDecision(decisionType) {
    // Fallback decisions when API fails
    const alivePlayers = this.gameStore.players.filter(
      (p) => p.isAlive && p.id !== this.playerId
    );

    switch (decisionType) {
      case "vote":
        // Vote for random player
        return alivePlayers[Math.floor(Math.random() * alivePlayers.length)].id;

      case "night_action":
        if (this.role === "Doctor" || this.role === "Detective") {
          return alivePlayers[Math.floor(Math.random() * alivePlayers.length)]
            .id;
        }
        return null; // Mafia handled separately

      case "discussion":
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

    // Get all discussions from current day for full context
    const currentDayDiscussions = discussions
      .filter((d) => d.day === day)
      .map((d) => {
        const playerName =
          players.find((p) => p.id === d.playerId)?.name || "System";
        return `${
          d.day === day ? `Day ${d.day}` : `Day ${d.day}`
        }: ${playerName}: ${d.text}`;
      })
      .join("\n");

    // If no discussions today, get recent discussions from previous days
    let discussionHistory = currentDayDiscussions;
    if (!discussionHistory) {
      discussionHistory = discussions
        .slice(-15) // Last 15 messages for context
        .map((d) => {
          const playerName =
            players.find((p) => p.id === d.playerId)?.name || "System";
          return `Day ${d.day}: ${playerName}: ${d.text}`;
        })
        .join("\n");
    }

    // Get alive players
    const alivePlayers = players.filter((p) => p.isAlive).map((p) => p.name);

    return {
      day,
      phase,
      myRole: this.role,
      alivePlayers,
      recentDiscussion: discussionHistory,
      beliefSummary: this.getBeliefSummary(),
    };
  }

  getBeliefSummary() {
    const players = this.gameStore.players;
    const suspicions = Object.entries(this.beliefState)
      .map(([playerId, suspicion]) => {
        const playerName = players.find(
          (p) => p.id === parseInt(playerId)
        )?.name;
        const level =
          suspicion > 0.7 ? "high" : suspicion > 0.5 ? "medium" : "low";
        return `${playerName}: ${level} suspicion`;
      })
      .join(", ");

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
      ...message,
    });
  }

  addVoteObservation(voterId, targetId) {
    this.votingHistory.push({
      day: this.agent.gameStore.day,
      voterId,
      targetId,
    });
  }

  getRecentDiscussion(limit = 5) {
    return this.discussionHistory.slice(-limit);
  }

  getVotingPatterns() {
    // Analyze voting patterns to identify suspicious behavior
    const patterns = {};
    this.votingHistory.forEach((vote) => {
      if (!patterns[vote.voterId]) {
        patterns[vote.voterId] = {};
      }
      patterns[vote.voterId][vote.targetId] =
        (patterns[vote.voterId][vote.targetId] || 0) + 1;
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
    Object.keys(votingPatterns).forEach((voterId) => {
      const targets = Object.keys(votingPatterns[voterId]);
      targets.forEach((targetId) => {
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

    recentDiscussion.forEach((message) => {
      // Simple keyword analysis
      const suspiciousWords = ["trust", "innocent", "village", "clear"];
      const defensiveWords = ["why", "what", "accusing", "evidence"];

      const hasSuspiciousWords = suspiciousWords.some((word) =>
        message.text.toLowerCase().includes(word)
      );

      if (hasSuspiciousWords && message.playerId !== this.agent.playerId) {
        // Slightly increase suspicion
        this.agent.beliefState[message.playerId] = Math.min(
          1.0,
          this.agent.beliefState[message.playerId] + 0.1
        );
      }
    });
  }

  processDeath(playerId) {
    // When someone dies, update beliefs based on their role
    const player = this.agent.gameStore.players.find((p) => p.id === playerId);
    if (player && player.revealRole) {
      if (player.role === "Mafia") {
        // Reduce suspicion of players who voted for this mafia
        const voters = this.agent.memory.votingHistory
          .filter((v) => v.targetId === playerId)
          .map((v) => v.voterId);

        voters.forEach((voterId) => {
          this.agent.beliefState[voterId] *= 0.7;
        });
      }
    }
  }

  wasPlayerMafia(playerId) {
    const player = this.agent.gameStore.players.find((p) => p.id === playerId);
    return player && player.revealRole && player.role === "Mafia";
  }

  normalizeBeliefs() {
    // Ensure beliefs sum to reasonable values and stay within bounds
    Object.keys(this.agent.beliefState).forEach((playerId) => {
      this.agent.beliefState[playerId] = Math.max(
        0,
        Math.min(1, this.agent.beliefState[playerId])
      );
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
      case "discussion":
        return await this.makeDiscussionDecision(context);

      case "vote":
        return this.makeVotingDecision();

      case "night_action":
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
    const gameContext = this.agent.getSummarizedContext();
    const totalPlayers = gameContext.alivePlayers.length;

    // Determine available roles based on player count
    const hasDoctor = totalPlayers >= 6;
    const hasDetective = totalPlayers >= 6;
    const roleInfo =
      hasDoctor && hasDetective
        ? "with Doctor and Detective roles"
        : "without special roles (only villagers and mafia)";

    const myRoleDescription =
      this.agent.role === "Mafia"
        ? "a member of the Mafia team (secretly working with other mafia)"
        : "a Villager (trying to identify and eliminate the mafia)";

    const votingPrompt = `You are ${
      this.agent.name
    }, playing Werewolf (Mafia) game as ${myRoleDescription}.

GAME RULES:
- This game has ${totalPlayers} players ${roleInfo}
- Day 1: Discussion only, no voting, directly to Night 1
- Night 1: NO kills or eliminations (mafia team reveal only, no actions)
- Voting: Each player can vote for multiple suspicious players
- Majority rule: Player with most votes gets eliminated

CURRENT GAME STATE:
- Day: ${gameContext.day}
- All living players: ${gameContext.alivePlayers.join(", ")}
- Your current suspicions: ${gameContext.beliefSummary}

FULL DISCUSSION HISTORY (most recent messages):
${gameContext.recentDiscussion}

INSTRUCTIONS FOR YOUR VOTE:
- As ${this.agent.name}, vote for players you genuinely suspect are mafia
- You can vote for multiple players if you're suspicious of several
- Base your vote on discussion behavior and the game rules
- Don't vote randomly - be strategic
- Return only player names separated by commas, or "no one"

Who do you want to vote for as ${
      this.agent.name
    }? Examples: "Alice, Bob" or "Charlie" or "no one"`;

    // Vote for multiple suspicious players (up to 2-3)
    // Include players with suspicion > 0.4 (neutral to suspicious)
    const suspiciousPlayers = Object.entries(this.agent.beliefState)
      .filter(([playerId, suspicion]) => suspicion > 0.4) // Lower threshold to allow voting
      .sort(([, a], [, b]) => b - a) // Sort by suspicion descending
      .slice(0, Math.min(3, Math.ceil(totalPlayers / 3))) // Vote for up to 1/3 of players, max 3
      .map(([playerId]) => parseInt(playerId));

    // If no suspicious players, vote for 1-2 random players to ensure voting happens
    if (suspiciousPlayers.length === 0) {
      const allPlayers = Object.keys(this.agent.beliefState).map((id) =>
        parseInt(id)
      );
      const randomPlayers = allPlayers
        .sort(() => Math.random() - 0.5) // Shuffle
        .slice(0, Math.min(2, allPlayers.length)); // Pick 1-2 random players
      return randomPlayers;
    }

    // Return array of suspicious player IDs
    return suspiciousPlayers;
  }

  makeNightActionDecision() {
    const gameContext = this.agent.getSummarizedContext();
    const totalPlayers = gameContext.alivePlayers.length;

    // Check if Doctor/Detective roles exist based on game setup
    const hasDoctor = totalPlayers >= 6;
    const hasDetective = totalPlayers >= 6;

    if (this.agent.role === "Mafia") {
      // Kill player with highest suspicion (likely town)
      let maxSuspicion = 0;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          if (suspicion > maxSuspicion) {
            maxSuspicion = suspicion;
            targetId = parseInt(playerId);
          }
        }
      );

      return targetId;
    }

    if (this.agent.role === "Doctor" && hasDoctor) {
      // Protect player with lowest suspicion (likely town)
      let minSuspicion = 1;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          if (suspicion < minSuspicion) {
            minSuspicion = suspicion;
            targetId = parseInt(playerId);
          }
        }
      );

      return targetId;
    }

    if (this.agent.role === "Detective" && hasDetective) {
      // Investigate player with highest suspicion
      let maxSuspicion = 0;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          if (suspicion > maxSuspicion) {
            maxSuspicion = suspicion;
            targetId = parseInt(playerId);
          }
        }
      );

      return targetId;
    }

    return null; // Role doesn't exist
  }

  buildDiscussionPrompt(context) {
    const gameContext = this.agent.getSummarizedContext();
    const totalPlayers = gameContext.alivePlayers.length;

    // Determine available roles based on player count
    const hasDoctor = totalPlayers >= 6;
    const hasDetective = totalPlayers >= 6;
    const roleInfo =
      hasDoctor && hasDetective
        ? "with Doctor and Detective roles"
        : "without special roles (only villagers and mafia)";

    const gameRules = `
WEREWOLF GAME RULES:
- This game has ${totalPlayers} players ${roleInfo}
- Day 1: Discussion only, no voting, directly to Night 1
- Night 1: NO kills or eliminations (mafia team reveal only, no actions)
- From Day 2+: Normal gameplay with voting and eliminations
- Mafia win when mafia count >= villager count
- Citizens win by eliminating all mafia
${
  hasDoctor
    ? "- Doctor can save one person per night (can't save same person twice)"
    : ""
}
${hasDetective ? "- Detective can investigate one person per night" : ""}`;

    const nightOneNote =
      gameContext.day === 1 && gameContext.phase === "day"
        ? "\nNOTE: We just finished Night 1, which had NO eliminations (this is normal for the first night)."
        : gameContext.day === 2 && gameContext.phase === "day"
        ? "\nNOTE: Night 1 had no kills (this is normal - first night has no eliminations)."
        : "";

    const myRoleDescription =
      this.agent.role === "Mafia"
        ? "a member of the Mafia team (secretly working with other mafia)"
        : "a Villager (trying to identify and eliminate the mafia)";

    return `You are ${
      this.agent.name
    }, playing Werewolf (Mafia) game as ${myRoleDescription}.

${gameRules}

CURRENT GAME STATE:
- Day: ${gameContext.day}
- Phase: ${gameContext.phase}
- All living players: ${gameContext.alivePlayers.join(", ")}
- Your current suspicions: ${gameContext.beliefSummary}${nightOneNote}

FULL DISCUSSION HISTORY (most recent messages):
${gameContext.recentDiscussion}

INSTRUCTIONS FOR YOUR RESPONSE:
- Write naturally as ${this.agent.name} - use first person (I, me, my)
- Reference other players by name when discussing suspicions
- Acknowledge what others have said and respond to them directly
- Stay in character as a ${this.agent.role} - be helpful to your team
- Keep your message under 200 characters
- Be conversational and strategic, not robotic
- Don't mention being an AI or any meta-game concepts

What do you want to say in the discussion as ${this.agent.name}?`;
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
      console.error("LLM API call failed:", error);
      return "I need more time to think about this situation.";
    }
  }

  async callLLMAPI(prompt) {
    let apiUrl, headers, body;

    if (this.agent.aiType === "openai") {
      apiUrl = "https://api.openai.com/v1/chat/completions";
      headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.agent.apiKey}`,
      };
      body = {
        model: "gpt-4o-mini", // Use a known working model
        messages: [{ role: "user", content: prompt }],
        max_tokens: 150,
        temperature: 0.7,
      };
    } else if (this.agent.aiType === "grok") {
      // Using OpenAI-compatible format for Grok
      apiUrl = "https://api.x.ai/v1/chat/completions";
      headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.agent.apiKey}`,
      };
      body = {
        model: "grok-4-fast-reasoning", // Faster model as requested
        messages: [{ role: "user", content: prompt }],
        max_tokens: 150,
        temperature: 0.7,
      };
    } else {
      throw new Error(`Unsupported AI type: ${this.agent.aiType}`);
    }

    console.log(`Making API call to ${apiUrl} with model ${body.model}`);

    const response = await fetch(apiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        `API call failed: ${response.status} ${response.statusText}`,
        errorText
      );
      throw new Error(
        `API call failed: ${response.status} ${response.statusText} - ${errorText}`
      );
    }

    const data = await response.json();
    console.log(`API call successful for ${body.model}`);
    return data.choices[0].message.content.trim();
  }
}

export { AIAgent };
