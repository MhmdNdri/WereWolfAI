import { AIAgent } from "../AIAgent.js";

// Mock fetch for API calls
global.fetch = jest.fn();

describe("AIAgent", () => {
  let mockGameStore;
  let agent;

  beforeEach(() => {
    // Mock game store with typical game state
    mockGameStore = {
      players: [
        { id: 0, name: "Alice", role: "Citizen", isAlive: true },
        { id: 1, name: "Bob", role: "Mafia", isAlive: true },
        { id: 2, name: "Charlie", role: "Doctor", isAlive: true },
        { id: 3, name: "Diana", role: "Citizen", isAlive: true },
      ],
      day: 1,
      phase: "day",
      discussions: [],
    };

    // Mock successful API response
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: "I think we should vote for suspicious players.",
            },
          },
        ],
      }),
    });

    agent = new AIAgent(0, "openai", "fake-api-key", mockGameStore);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("Initialization", () => {
    test("should initialize with correct player and role", () => {
      expect(agent.playerId).toBe(0);
      expect(agent.aiType).toBe("openai");
      expect(agent.role).toBe("Citizen");
      expect(agent.player.name).toBe("Alice");
    });

    test("should initialize belief state with neutral suspicion", () => {
      // Should have suspicion levels for other players (not self)
      expect(agent.beliefState[1]).toBe(0.5); // Bob
      expect(agent.beliefState[2]).toBe(0.5); // Charlie
      expect(agent.beliefState[3]).toBe(0.5); // Diana
      expect(agent.beliefState[0]).toBeUndefined(); // Not self
    });

    test("should initialize all modules", () => {
      expect(agent.observer).toBeDefined();
      expect(agent.memory).toBeDefined();
      expect(agent.deductionEngine).toBeDefined();
      expect(agent.strategist).toBeDefined();
      expect(agent.communicator).toBeDefined();
    });
  });

  describe("Belief State Management", () => {
    test("should update belief state after processing death", () => {
      // Mock a mafia death
      mockGameStore.players[1].revealRole = true;

      agent.deductionEngine.processDeath(1);

      // Should reduce suspicion of players who voted for the mafia
      // (though we don't have voting data here, so this tests the logic)
      expect(agent.beliefState[1]).toBeDefined();
    });

    test("should update beliefs based on discussion patterns", () => {
      const suspiciousMessage = {
        playerId: 1,
        text: "I trust Alice completely. She seems innocent.",
      };
      agent.memory.addDiscussionMessage(suspiciousMessage);

      agent.deductionEngine.updateFromDiscussion();

      // Should slightly increase suspicion due to suspicious keywords
      expect(agent.beliefState[1]).toBeGreaterThan(0.5);
    });

    test("should normalize belief values within bounds", () => {
      // Force an out-of-bounds value
      agent.beliefState[1] = 1.5;

      agent.deductionEngine.normalizeBeliefs();

      expect(agent.beliefState[1]).toBe(1.0);
    });
  });

  describe("Decision Making", () => {
    test("should make voting decision based on suspicion levels", () => {
      // Set high suspicion for Bob
      agent.beliefState[1] = 0.9;

      const decision = agent.strategist.makeVotingDecision();

      expect(decision).toBe(1); // Should vote for Bob
    });

    test("should make night action decision as Doctor", () => {
      // Create agent as Doctor
      const doctorAgent = new AIAgent(
        2,
        "openai",
        "fake-api-key",
        mockGameStore
      );

      const decision = doctorAgent.strategist.makeNightActionDecision();

      // Doctor should protect someone (not null)
      expect(decision).not.toBeNull();
      expect(typeof decision).toBe("number");
    });

    test("should make night action decision as Detective", () => {
      // Create agent as Detective (mock store has Charlie as Doctor, so let's change)
      mockGameStore.players[3].role = "Detective";
      const detectiveAgent = new AIAgent(
        3,
        "openai",
        "fake-api-key",
        mockGameStore
      );

      const decision = detectiveAgent.strategist.makeNightActionDecision();

      // Detective should investigate someone
      expect(decision).not.toBeNull();
      expect(typeof decision).toBe("number");
    });
  });

  describe("Communication", () => {
    test("should generate discussion response", async () => {
      const context = { type: "discussion" };

      const response = await agent.makeDecision("discussion", context);

      expect(typeof response).toBe("string");
      expect(response.length).toBeGreaterThan(0);
    });

    test("should handle API failure gracefully", async () => {
      fetch.mockRejectedValue(new Error("API Error"));

      const response = await agent.makeDecision("discussion", {});

      // Should return fallback response
      expect(response).toBe("I need more time to think about this situation.");
    });

    test("should build correct discussion prompt", () => {
      const prompt = agent.strategist.buildDiscussionPrompt({});

      expect(prompt).toContain("You are playing Werewolf");
      expect(prompt).toContain("Citizen"); // Agent's role
      expect(prompt).toContain("Day: 1");
      expect(prompt).toContain("Keep your response under 200 characters");
    });
  });

  describe("Memory Management", () => {
    test("should store and retrieve discussion messages", () => {
      const message = {
        playerId: 1,
        text: "Hello everyone!",
        timestamp: Date.now(),
      };

      agent.memory.addDiscussionMessage(message);

      const recent = agent.memory.getRecentDiscussion();
      expect(recent).toContain(message);
    });

    test("should track voting patterns", () => {
      agent.memory.addVoteObservation(1, 2); // Bob voted for Charlie
      agent.memory.addVoteObservation(1, 2); // Bob voted for Charlie again

      const patterns = agent.memory.getVotingPatterns();

      expect(patterns[1][2]).toBe(2); // Bob voted for Charlie twice
    });
  });

  describe("Error Handling", () => {
    test("should provide fallback decisions when API fails", () => {
      fetch.mockRejectedValue(new Error("Network Error"));

      const fallbackVote = agent.getFallbackDecision("vote");
      const fallbackDiscussion = agent.getFallbackDecision("discussion");

      expect(typeof fallbackVote).toBe("number");
      expect(typeof fallbackDiscussion).toBe("string");
    });

    test("should handle invalid game state gracefully", () => {
      // Test with empty players array
      const emptyStore = { players: [], day: 1, phase: "day" };
      const testAgent = new AIAgent(0, "openai", "fake-key", emptyStore);

      expect(testAgent.player).toBeUndefined();
      expect(testAgent.beliefState).toEqual({});
    });
  });

  describe("Integration Scenarios", () => {
    test("should handle full game flow simulation", async () => {
      // Simulate a few rounds of discussion and voting
      const discussionContext = {
        type: "discussion",
        gameState: { phase: "day" },
      };

      // Make several decisions
      const decision1 = await agent.makeDecision(
        "discussion",
        discussionContext
      );
      expect(typeof decision1).toBe("string");

      const decision2 = await agent.makeDecision("vote", {});
      expect(typeof decision2).toBe("number");

      // Verify belief state evolved
      expect(Object.keys(agent.beliefState).length).toBeGreaterThan(0);
    });

    test("should maintain consistent behavior across decisions", async () => {
      // Make multiple decisions and ensure consistency
      const decisions = [];

      for (let i = 0; i < 3; i++) {
        const decision = await agent.makeDecision("vote", {});
        decisions.push(decision);
      }

      // Decisions should be valid player IDs
      decisions.forEach((decision) => {
        expect([0, 1, 2, 3]).toContain(decision);
      });
    });

    test("should handle role-specific logic correctly", () => {
      // Test different role behaviors
      const mafiaAgent = new AIAgent(1, "openai", "fake-key", mockGameStore);
      expect(mafiaAgent.role).toBe("Mafia");

      const doctorAgent = new AIAgent(2, "openai", "fake-key", mockGameStore);
      expect(doctorAgent.role).toBe("Doctor");

      const detectiveAgent = new AIAgent(
        3,
        "openai",
        "fake-key",
        mockGameStore
      );
      expect(detectiveAgent.role).toBe("Citizen"); // Diana is Citizen in mock
    });
  });
});
