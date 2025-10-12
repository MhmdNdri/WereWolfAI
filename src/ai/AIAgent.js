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
    this.name = this.player.name; // ✅ FIXED: Store the player's name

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
    const jailRound = this.gameStore.jailRound || 0;

    // Get discussions based on current phase
    let relevantDiscussions = [];

    if (phase === "jail") {
      // In jail phase: show current day discussions + current jail round discussions
      relevantDiscussions = discussions.filter(
        (d) =>
          d.day === day &&
          (d.phase === "day" ||
            (d.phase === "jail" && d.jailRound === jailRound))
      );
    } else if (phase === "day" || phase === "voting") {
      // In day/voting phase: show current day discussions only
      relevantDiscussions = discussions.filter(
        (d) => d.day === day && d.phase === "day"
      );
    } else {
      // For other phases (night, etc), show recent history
      relevantDiscussions = discussions.slice(-15);
    }

    // Format discussion history
    const discussionHistory = relevantDiscussions
      .map((d) => {
        const playerName =
          players.find((p) => p.id === d.playerId)?.name || "System";
        const phaseLabel = d.phase === "jail" ? `[JAIL]` : "";
        return `Day ${d.day}${phaseLabel}: ${playerName}: ${d.text}`;
      })
      .join("\n");

    // Fallback to recent messages if no relevant discussions
    const finalDiscussionHistory =
      discussionHistory.length > 0
        ? discussionHistory
        : discussions
            .slice(-15) // Last 15 messages for context
            .map((d) => {
              const playerName =
                players.find((p) => p.id === d.playerId)?.name || "System";
              return `Day ${d.day}: ${playerName}: ${d.text}`;
            })
            .join("\n");

    // Get alive players
    const alivePlayers = players.filter((p) => p.isAlive).map((p) => p.name);

    // ✅ NEW: Track who has spoken vs who is waiting for their turn (for pass-device gameplay)
    const playersWhoSpoke = new Set(
      relevantDiscussions
        .filter((d) => d.playerId !== -1) // Exclude system messages
        .map((d) => d.playerId)
    );

    const alivePlayerObjects = players.filter((p) => p.isAlive);
    const spokenPlayers = alivePlayerObjects
      .filter((p) => playersWhoSpoke.has(p.id))
      .map((p) => p.name);
    const waitingPlayers = alivePlayerObjects
      .filter((p) => !playersWhoSpoke.has(p.id))
      .map((p) => p.name);

    return {
      day,
      phase,
      jailRound,
      myRole: this.role,
      alivePlayers,
      spokenPlayers, // ✅ Players who have already spoken this phase
      waitingPlayers, // ✅ Players waiting for their turn
      recentDiscussion: finalDiscussionHistory,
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
    // Analyze discussion content for suspicious patterns
    const recentDiscussion = this.agent.memory.getRecentDiscussion(10); // Last 10 messages
    const currentDayDiscussions = this.agent.gameStore.discussions.filter(
      (d) => d.day === this.agent.gameStore.day
    );

    // Analyze voting patterns and accusations
    const accusations = {}; // playerId -> count of times accused
    const defenses = {}; // playerId -> count of defensive messages
    const quietPlayers = new Set(
      this.agent.gameStore.players
        .filter((p) => p.isAlive && p.id !== this.agent.playerId)
        .map((p) => p.id)
    );

    currentDayDiscussions.forEach((message) => {
      if (message.playerId === -1) return; // Skip system messages

      // Track who has spoken (remove from quiet players)
      quietPlayers.delete(message.playerId);

      const text = message.text.toLowerCase();

      // Detect accusations (mentioning other players with suspicious words)
      const suspiciousKeywords = [
        "suspicious",
        "mafia",
        "suspect",
        "guilty",
        "lying",
        "vote",
      ];
      const defensiveKeywords = [
        "innocent",
        "not me",
        "trust me",
        "i swear",
        "believe me",
        "i'm not",
      ];
      const quietKeywords = [
        "quiet",
        "silent",
        "not talking",
        "suspicious silence",
      ];

      // Check for accusations
      this.agent.gameStore.players.forEach((player) => {
        if (player.id !== message.playerId && player.isAlive) {
          const mentionsPlayer = text.includes(player.name.toLowerCase());
          const hasSuspiciousWord = suspiciousKeywords.some((word) =>
            text.includes(word)
          );

          if (mentionsPlayer && hasSuspiciousWord) {
            accusations[player.id] = (accusations[player.id] || 0) + 1;
          }
        }
      });

      // Check for defensive language
      const isDefensive = defensiveKeywords.some((word) => text.includes(word));
      if (isDefensive && message.playerId !== this.agent.playerId) {
        defenses[message.playerId] = (defenses[message.playerId] || 0) + 1;
      }
    });

    // Update beliefs based on analysis
    // 1. Players being accused multiple times -> slightly increase suspicion
    Object.entries(accusations).forEach(([playerId, count]) => {
      if (count >= 2) {
        this.agent.beliefState[playerId] = Math.min(
          1.0,
          this.agent.beliefState[playerId] + 0.05 * count
        );
      }
    });

    // 2. Overly defensive players -> increase suspicion
    Object.entries(defenses).forEach(([playerId, count]) => {
      if (count >= 2) {
        this.agent.beliefState[playerId] = Math.min(
          1.0,
          this.agent.beliefState[playerId] + 0.08
        );
      }
    });

    // 3. Players who spoke but gave very short/generic messages -> slightly increase suspicion
    // ✅ FIXED: Don't penalize players who haven't had their turn yet!
    currentDayDiscussions.forEach((message) => {
      if (message.playerId === -1 || message.playerId === this.agent.playerId)
        return;

      // Check if message is very short (< 50 chars) or too generic
      const isVeryShort = message.text.length < 50;
      const isGeneric = [
        "ok",
        "agree",
        "yes",
        "no",
        "maybe",
        "idk",
        "hmm",
      ].some((word) => message.text.toLowerCase().trim() === word);

      if (isVeryShort || isGeneric) {
        // Player spoke but didn't contribute much
        this.agent.beliefState[message.playerId] = Math.min(
          1.0,
          (this.agent.beliefState[message.playerId] || 0.5) + 0.02
        );
      }
    });

    // 4. Random noise to prevent stagnation (simulate human uncertainty)
    //    Add small random changes to create more variation
    Object.keys(this.agent.beliefState).forEach((playerId) => {
      const currentSuspicion = this.agent.beliefState[playerId];
      // Add random noise between -0.05 and +0.05
      const noise = (Math.random() - 0.5) * 0.1;
      this.agent.beliefState[playerId] = Math.max(
        0.2, // Minimum suspicion
        Math.min(0.9, currentSuspicion + noise) // Maximum suspicion (cap at 0.9)
      );
    });

    // 5. ✅ NEW: Force at least one "most suspicious" player after Day 2
    if (this.agent.gameStore.day >= 2) {
      const beliefs = Object.entries(this.agent.beliefState);
      if (beliefs.length > 0) {
        // Sort by suspicion descending
        beliefs.sort(([, a], [, b]) => b - a);

        // Boost the top suspect to at least 0.6
        const [topSuspectId, topSuspicion] = beliefs[0];
        if (topSuspicion < 0.6) {
          this.agent.beliefState[topSuspectId] = 0.6 + Math.random() * 0.1;
          console.log(
            `🎯 ${this.agent.name} is now suspicious of player ${topSuspectId}`
          );
        }
      }
    }

    console.log(
      `🧠 ${this.agent.name} updated beliefs:`,
      this.agent.beliefState
    );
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
- TWO-STAGE VOTING SYSTEM:
  1. Voting Phase: Each player can vote for MULTIPLE suspicious players
  2. Majority Rule: Players with MAJORITY votes (>= half of alive players) go to JAIL
  3. Jail Phase: Jailed players defend themselves, then ALL players vote to eliminate ONE
  4. Only the player eliminated from jail dies (not everyone in jail!)
- Important: Voting doesn't directly eliminate - it sends people to jail first!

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

    // Vote for players based on suspicion levels with dynamic thresholds
    // Strategy: Vote for anyone with suspicion > 0.55 (above neutral)
    // This allows voting for 0 to all players based on actual suspicion
    const allSuspicions = Object.entries(this.agent.beliefState);

    // High suspicion: definitely vote (> 0.65)
    const highSuspicion = allSuspicions
      .filter(([playerId, suspicion]) => suspicion > 0.65)
      .map(([playerId]) => parseInt(playerId));

    // Medium-high suspicion: vote if we have evidence (> 0.55)
    const mediumSuspicion = allSuspicions
      .filter(([playerId, suspicion]) => suspicion > 0.55 && suspicion <= 0.65)
      .map(([playerId]) => parseInt(playerId));

    // Combine and sort by suspicion level
    const voteCandidates = allSuspicions
      .filter(([playerId, suspicion]) => suspicion > 0.55)
      .sort(([, a], [, b]) => b - a) // Sort by suspicion descending
      .map(([playerId]) => parseInt(playerId));

    // Strategic decision:
    // - If 3+ high suspicion players, focus on those
    // - If 1-2 high suspicion, include medium suspects
    // - If no clear suspects, vote for 0-1 based on average suspicion
    if (highSuspicion.length >= 3) {
      return highSuspicion; // Multiple strong suspects
    } else if (highSuspicion.length > 0) {
      return voteCandidates.slice(0, Math.min(4, voteCandidates.length)); // Top suspects
    } else if (mediumSuspicion.length > 0) {
      // Some medium suspects - vote for top 1-2
      return voteCandidates.slice(0, Math.min(2, voteCandidates.length));
    } else {
      // No clear suspects - vote for 0 or 1 based on highest suspicion
      const highestSuspicion = allSuspicions.sort(([, a], [, b]) => b - a)[0];
      if (highestSuspicion && highestSuspicion[1] > 0.52) {
        // Vote for highest if above 0.52 (slightly suspicious)
        return [parseInt(highestSuspicion[0])];
      }
      // No one is suspicious enough - don't vote for anyone
      return [];
    }
  }

  makeNightActionDecision() {
    const gameContext = this.agent.getSummarizedContext();
    const totalPlayers = gameContext.alivePlayers.length;

    // Check if Doctor/Detective roles exist based on game setup
    const hasDoctor = totalPlayers >= 6;
    const hasDetective = totalPlayers >= 6;

    if (this.agent.role === "Mafia") {
      // ✅ CRITICAL FIX: Get all mafia player IDs (teammates)
      // Mafia should NEVER kill their own teammates!
      const allMafiaIds = this.agent.gameStore.players
        .filter((p) => p.role === "Mafia")
        .map((p) => p.id);

      console.log("🔪 Mafia making kill decision:", {
        mafiaPlayerId: this.agent.playerId,
        allMafiaTeammates: allMafiaIds,
        beliefState: this.agent.beliefState,
        day: this.agent.gameStore.day,
      });

      // ✅ IMPROVED: Kill player with LOWEST suspicion (they're likely innocent)
      // Strategy: Mafia wants to kill citizens, not other mafia
      // Lower suspicion = more likely to be citizen
      let minSuspicion = 1;
      let targetId = null;

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          const playerIdInt = parseInt(playerId);
          // ✅ CRITICAL: Skip if this player is a mafia teammate!
          if (allMafiaIds.includes(playerIdInt)) {
            console.log(
              `⚠️ Skipping mafia teammate: Player ${playerId} (${
                this.agent.gameStore.players.find((p) => p.id === playerIdInt)
                  ?.name
              })`
            );
            return; // Skip mafia teammates
          }

          if (suspicion < minSuspicion) {
            minSuspicion = suspicion;
            targetId = playerIdInt;
          }
        }
      );

      // ✅ FALLBACK: If no target found, choose a random alive NON-MAFIA player
      if (targetId === null) {
        const alivePlayers = this.agent.gameStore.players.filter(
          (p) =>
            p.isAlive &&
            p.id !== this.agent.playerId &&
            !allMafiaIds.includes(p.id) // ✅ CRITICAL: Exclude all mafia!
        );
        if (alivePlayers.length > 0) {
          const randomPlayer =
            alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
          targetId = randomPlayer.id;
          console.log(
            "⚠️ Mafia using random fallback target:",
            randomPlayer.name,
            "(non-mafia)"
          );
        } else {
          console.log("🚨 ERROR: No valid non-mafia targets available!");
        }
      }

      console.log(
        "🎯 Mafia selected target:",
        targetId,
        targetId
          ? this.agent.gameStore.players.find((p) => p.id === targetId)?.name
          : "NONE",
        "with suspicion:",
        minSuspicion
      );
      return targetId;
    }

    if (this.agent.role === "Doctor" && hasDoctor) {
      // ✅ IMPROVED: Protect player with LOWEST suspicion (they're likely innocent)
      // Strategy: Doctor wants to save citizens, not mafia
      // Lower suspicion = more likely to be citizen
      let minSuspicion = 1;
      let targetId = null;

      console.log("💊 Doctor making save decision:", {
        beliefState: this.agent.beliefState,
        day: this.agent.gameStore.day,
      });

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          if (suspicion < minSuspicion) {
            minSuspicion = suspicion;
            targetId = parseInt(playerId);
          }
        }
      );

      // ✅ FALLBACK: If no target found, choose a random alive player (excluding self)
      if (targetId === null) {
        const alivePlayers = this.agent.gameStore.players.filter(
          (p) => p.isAlive && p.id !== this.agent.playerId
        );
        if (alivePlayers.length > 0) {
          const randomPlayer =
            alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
          targetId = randomPlayer.id;
          console.log(
            "⚠️ Doctor using random fallback target:",
            randomPlayer.name
          );
        }
      }

      console.log(
        "🎯 Doctor selected target:",
        targetId,
        "with suspicion:",
        minSuspicion
      );
      return targetId;
    }

    if (this.agent.role === "Detective" && hasDetective) {
      // ✅ IMPROVED: Investigate player with HIGHEST suspicion (they're likely mafia)
      // Strategy: Detective wants to identify mafia
      // Higher suspicion = more likely to be mafia
      let maxSuspicion = 0;
      let targetId = null;

      console.log("🔍 Detective making investigation decision:", {
        beliefState: this.agent.beliefState,
        day: this.agent.gameStore.day,
      });

      Object.entries(this.agent.beliefState).forEach(
        ([playerId, suspicion]) => {
          if (suspicion > maxSuspicion) {
            maxSuspicion = suspicion;
            targetId = parseInt(playerId);
          }
        }
      );

      // ✅ FALLBACK: If no target found, choose a random alive player (excluding self)
      if (targetId === null) {
        const alivePlayers = this.agent.gameStore.players.filter(
          (p) => p.isAlive && p.id !== this.agent.playerId
        );
        if (alivePlayers.length > 0) {
          const randomPlayer =
            alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
          targetId = randomPlayer.id;
          console.log(
            "⚠️ Detective using random fallback target:",
            randomPlayer.name
          );
        }
      }

      console.log(
        "🎯 Detective selected target:",
        targetId,
        "with suspicion:",
        maxSuspicion
      );
      return targetId;
    }

    return null; // Role doesn't exist
  }

  buildDiscussionPrompt(context) {
    const gameContext = this.agent.getSummarizedContext();
    const totalPlayers = gameContext.alivePlayers.length;
    const isJailPhase = gameContext.phase === "jail";

    // Check if this AI player is in jail
    const jailedPlayers = this.agent.gameStore.jailedPlayers || [];
    const isInJail = jailedPlayers.includes(this.agent.playerId);

    // Determine available roles based on player count
    const hasDoctor = totalPlayers >= 6;
    const hasDetective = totalPlayers >= 6;
    const roleInfo =
      hasDoctor && hasDetective
        ? "with Doctor and Detective roles"
        : "without special roles (only villagers and mafia)";

    // ✅ Day 1 specific reminder
    const isDayOne = gameContext.day === 1;
    const dayOneWarning = isDayOne
      ? `
⚠️ CRITICAL REMINDER: THIS IS DAY 1 - THE VERY FIRST DAY OF THE GAME!
- There has been NO NIGHT PHASE yet
- NO ONE has died or been killed yet
- This is the FIRST time everyone is discussing
- DO NOT say "last night" or "no kill last night" - there was NO NIGHT yet!
- Start with fresh observations and first impressions only
`
      : "";

    // Calculate mafia count for AI's knowledge
    const mafiaCount = this.agent.gameStore.players.filter(
      (p) => p.role === "Mafia"
    ).length;

    const gameRules = `
WEREWOLF GAME RULES:
- This game has ${totalPlayers} players total ${roleInfo}
- Mafia count: ${mafiaCount} mafia in this game
- Day 1: Discussion only, no voting, directly to Night 1
- Night 1: NO kills or eliminations (mafia team reveal only, no actions)
- From Day 2+: Normal gameplay with voting and eliminations

TWO-STAGE VOTING SYSTEM:
- Voting Phase: Each player votes for MULTIPLE suspicious players
- Majority Rule: Players with MAJORITY votes (>= half alive) go to JAIL
- Jail Phase: Jailed players defend themselves, then everyone votes to eliminate ONE
- Only the player with most jail votes is eliminated (others go free)

WIN CONDITIONS:
- Mafia win when mafia count >= villager count
- Citizens win by eliminating ALL mafia

SPECIAL ROLES:
${
  hasDoctor
    ? "- Doctor can save one person per night (can't save same person twice in a row)"
    : ""
}
${
  hasDetective
    ? "- Detective can investigate one person per night to learn their role"
    : ""
}
${
  !hasDoctor && !hasDetective
    ? "- No special roles in this game (only villagers and mafia)"
    : ""
}

${dayOneWarning}`;

    const nightOneNote =
      gameContext.day === 1 && gameContext.phase === "day"
        ? "" // ✅ Remove this - covered by dayOneWarning
        : gameContext.day === 2 && gameContext.phase === "day"
        ? "\nNOTE: Night 1 had no kills (this is normal - first night has no eliminations)."
        : "";

    const myRoleDescription =
      this.agent.role === "Mafia"
        ? "a member of the Mafia team (secretly working with other mafia)"
        : "a Villager (trying to identify and eliminate the mafia)";

    // Special instructions for jail phase
    const jailInstructions =
      isJailPhase && isInJail
        ? `
⚠️ IMPORTANT - YOU ARE IN JAIL ⚠️
You have been voted into jail and are at risk of elimination!
- This is your chance to defend yourself and prove your innocence
- Explain why you're NOT mafia
- Point out who you think the REAL mafia are
- Reference the discussion history to support your defense
- Be convincing - your life depends on it!
- If you're actually mafia, try to deflect suspicion onto citizens
`
        : isJailPhase
        ? `
NOTE: This is the JAIL phase. Some players are in jail defending themselves.
You are NOT in jail, so you're observing their defenses.
Later you'll vote to eliminate one of them.
`
        : `
NOTE: This is the DAY discussion phase.
Share your observations, suspicions, and theories about who might be mafia.
`;

    return `You are ${
      this.agent.name
    }, playing Werewolf (Mafia) game as ${myRoleDescription}.

⚠️ IMPORTANT IDENTITY REMINDER ⚠️
- YOUR NAME IS: ${this.agent.name}
- You are speaking AS ${this.agent.name} (use "I", "me", "my")
- DO NOT refer to ${this.agent.name} in third person
- DO NOT say "${this.agent.name}, what do you think?" - YOU are ${
      this.agent.name
    }!
- When talking about yourself, say "I think" NOT "${this.agent.name} thinks"

${gameRules}

CURRENT GAME STATE:
- Day: ${gameContext.day}
- Phase: ${gameContext.phase}${
      isJailPhase ? ` (JAIL ROUND ${gameContext.jailRound})` : ""
    }
- All living players: ${gameContext.alivePlayers.join(", ")}
${
  isJailPhase
    ? `- Jailed players: ${jailedPlayers
        .map(
          (id) => this.agent.gameStore.players.find((p) => p.id === id)?.name
        )
        .join(", ")}`
    : ""
}
- Your current suspicions: ${gameContext.beliefSummary}${nightOneNote}

⚠️ IMPORTANT: TURN-BASED DISCUSSION ⚠️
This game uses PASS-THE-DEVICE gameplay - players speak ONE AT A TIME in order.
- Players who have spoken so far: ${
      gameContext.spokenPlayers.length > 0
        ? gameContext.spokenPlayers.join(", ")
        : "None yet"
    }
- Players waiting for their turn: ${
      gameContext.waitingPlayers.length > 0
        ? gameContext.waitingPlayers.join(", ")
        : "None"
    }
- DO NOT accuse players of being "quiet" if they're in the waiting list - they just haven't had their turn yet!
- Only consider someone "quiet" if they gave a very short/generic message when they DID speak

FULL DISCUSSION HISTORY:
${gameContext.recentDiscussion}

${jailInstructions}

INSTRUCTIONS FOR YOUR RESPONSE:
- YOU ARE ${this.agent.name} - speak in first person ONLY (I, me, my, mine)
- NEVER say your own name like you're talking to yourself
- Reference OTHER players by their names (not yourself!)
- DON'T just agree with everyone - have your own opinion!
- DON'T say "I agree" or "I think we should" - be more direct
- DON'T ask "what do you think?" - state your suspicions clearly
- Make SPECIFIC observations about players (who's defensive, who's quiet when they spoke, who's deflecting)
- If you're Mafia: Subtly deflect suspicion, blend in, accuse citizens
- If you're Citizen: Push hard on suspicious players, build cases
- Stay in character as a ${this.agent.role} - be helpful to your team
- Keep your message under 300 characters but make it count
- Be assertive and strategic, not passive
- Don't mention being an AI or any meta-game concepts
${isInJail ? "- DEFEND YOURSELF AGGRESSIVELY - your life depends on it!" : ""}
${
  !isInJail && this.agent.gameStore.day > 1
    ? "- SOMEONE needs to be voted out - who and why?"
    : ""
}

What do you want to say${isInJail ? " in your defense" : ""}?`;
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
